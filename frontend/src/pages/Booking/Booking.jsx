import { useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useBooking } from '../../context/BookingContext';
import { useAuth } from '../../context/AuthContext';
import { createBooking } from '../../services/bookingService';
import { createPaymentOrder, verifyPayment } from '../../services/paymentService';
import { formatPrice, formatDate, formatTime } from '../../utils/formatters';
import styles from './Booking.module.css';

function Booking() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const { bookingData, clearBooking, setPlayerCount } = useBooking();
  const [notes, setNotes] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  if (!user) {
    navigate('/login');
    return null;
  }

  if (!bookingData.turf || bookingData.selectedSlots.length === 0) {
    return (
      <div className="container" style={{ padding: '80px 0', textAlign: 'center' }}>
        <h2>No booking data</h2>
        <p style={{ color: 'var(--color-text-secondary)', marginTop: 8 }}>Please select a turf and time slots first.</p>
        <button onClick={() => navigate('/search')} className={styles.backBtn} style={{ marginTop: 24 }}>Browse Turfs</button>
      </div>
    );
  }

  const handlePayment = async () => {
    setLoading(true);
    setError('');
    try {
      // Create booking
      const { data: bookingRes } = await createBooking({
        turfId: id,
        date: bookingData.date,
        timeSlots: bookingData.selectedSlots,
        playerCount: bookingData.playerCount,
        notes,
      });

      // Create Razorpay order
      const { data: orderRes } = await createPaymentOrder(bookingRes.booking._id);

      // Open Razorpay checkout
      const options = {
        key: orderRes.key,
        amount: orderRes.order.amount,
        currency: orderRes.order.currency,
        name: 'TurfBook',
        description: `Booking - ${bookingData.turf.name}`,
        order_id: orderRes.order.id,
        handler: async (response) => {
          try {
            await verifyPayment({
              razorpay_order_id: response.razorpay_order_id,
              razorpay_payment_id: response.razorpay_payment_id,
              razorpay_signature: response.razorpay_signature,
            });
            clearBooking();
            navigate('/dashboard');
            alert('Booking confirmed! Check your dashboard for details.');
          } catch {
            setError('Payment verification failed. Please contact support.');
          }
        },
        prefill: { name: user.name, email: user.email, contact: user.phone || '' },
        theme: { color: '#00d4aa' },
      };

      if (window.Razorpay) {
        const rzp = new window.Razorpay(options);
        rzp.open();
      } else {
        // If Razorpay not loaded, just confirm the booking
        alert('Payment gateway not loaded. Booking created in pending state.');
        clearBooking();
        navigate('/dashboard');
      }
    } catch (err) {
      setError(err.response?.data?.message || 'Booking failed. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className={`container ${styles.page}`}>
      <h1 className={styles.title}>Confirm Your Booking</h1>

      <div className={styles.layout}>
        <div className={styles.details}>
          <div className={styles.card}>
            <h3>Turf Details</h3>
            <p className={styles.turfName}>{bookingData.turf.name}</p>
            <p className={styles.turfAddr}>📍 {bookingData.turf.address?.city}, {bookingData.turf.address?.state}</p>
          </div>

          <div className={styles.card}>
            <h3>Booking Details</h3>
            <div className={styles.row}>
              <span>Date</span>
              <span>{formatDate(bookingData.date)}</span>
            </div>
            <div className={styles.row}>
              <span>Time Slots</span>
              <div className={styles.slotList}>
                {bookingData.selectedSlots.map((s) => (
                  <span key={s.start} className={styles.slotChip}>
                    {formatTime(s.start)} – {formatTime(s.end)}
                  </span>
                ))}
              </div>
            </div>
          </div>

          <div className={styles.card}>
            <h3>Player Details</h3>
            <div className={styles.playerRow}>
              <label>Number of Players</label>
              <input
                type="number"
                min="1"
                max="30"
                value={bookingData.playerCount}
                onChange={(e) => setPlayerCount(Number(e.target.value))}
                className={styles.playerInput}
              />
            </div>
            <div className={styles.noteField}>
              <label>Special Requests (Optional)</label>
              <textarea
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Any special requirements..."
                className={styles.textarea}
                rows={3}
              />
            </div>
          </div>
        </div>

        <div className={styles.summaryCard}>
          <h3>Payment Summary</h3>
          <div className={styles.row}>
            <span>Price per hour</span>
            <span>{formatPrice(bookingData.turf.pricePerHour)}</span>
          </div>
          <div className={styles.row}>
            <span>Hours</span>
            <span>× {bookingData.selectedSlots.length}</span>
          </div>
          <div className={`${styles.row} ${styles.totalRow}`}>
            <strong>Total Amount</strong>
            <strong className={styles.totalAmount}>{formatPrice(bookingData.totalAmount)}</strong>
          </div>

          {error && <p className={styles.error}>{error}</p>}

          <button className={styles.payBtn} onClick={handlePayment} disabled={loading} id="pay-btn">
            {loading ? 'Processing...' : `Pay ${formatPrice(bookingData.totalAmount)}`}
          </button>
          <p className={styles.secure}>🔒 Secured by Razorpay</p>
        </div>
      </div>
    </div>
  );
}

export default Booking;
