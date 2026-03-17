const Booking = require('../models/Booking');
const Turf = require('../models/Turf');
const { asyncHandler } = require('../utils/helpers');

// @desc    Create a booking
// @route   POST /api/bookings
exports.createBooking = asyncHandler(async (req, res) => {
  const { turfId, date, timeSlots, playerCount, notes } = req.body;

  const turf = await Turf.findById(turfId);
  if (!turf) {
    return res.status(404).json({ success: false, message: 'Turf not found' });
  }

  // Check slot availability
  const dayStart = new Date(date);
  dayStart.setHours(0, 0, 0, 0);
  const dayEnd = new Date(date);
  dayEnd.setHours(23, 59, 59, 999);

  const existingBookings = await Booking.find({
    turf: turfId,
    date: { $gte: dayStart, $lte: dayEnd },
    status: { $in: ['confirmed', 'pending'] },
  });

  const bookedSlots = new Set();
  existingBookings.forEach((b) => b.timeSlots.forEach((s) => bookedSlots.add(s.start)));

  const conflictSlot = timeSlots.find((s) => bookedSlots.has(s.start));
  if (conflictSlot) {
    return res.status(400).json({
      success: false,
      message: `Slot ${conflictSlot.start} - ${conflictSlot.end} is already booked`,
    });
  }

  const totalAmount = timeSlots.length * turf.pricePerHour;

  const booking = await Booking.create({
    user: req.user._id,
    turf: turfId,
    date: dayStart,
    timeSlots,
    playerCount,
    totalAmount,
    notes,
  });

  await booking.populate('turf', 'name address images pricePerHour');

  res.status(201).json({ success: true, booking });
});

// @desc    Get user's bookings
// @route   GET /api/bookings/my
exports.getMyBookings = asyncHandler(async (req, res) => {
  const { status, page = 1, limit = 10 } = req.query;
  const query = { user: req.user._id };
  if (status) query.status = status;

  const skip = (Number(page) - 1) * Number(limit);
  const total = await Booking.countDocuments(query);
  const bookings = await Booking.find(query)
    .populate('turf', 'name address images pricePerHour')
    .sort({ createdAt: -1 })
    .skip(skip)
    .limit(Number(limit));

  res.json({ success: true, bookings, total, totalPages: Math.ceil(total / Number(limit)) });
});

// @desc    Get single booking
// @route   GET /api/bookings/:id
exports.getBooking = asyncHandler(async (req, res) => {
  const booking = await Booking.findById(req.params.id)
    .populate('turf', 'name address images pricePerHour amenities')
    .populate('user', 'name email phone');

  if (!booking) {
    return res.status(404).json({ success: false, message: 'Booking not found' });
  }

  // Ensure user owns this booking or is admin
  if (booking.user._id.toString() !== req.user._id.toString() && req.user.role !== 'admin') {
    return res.status(403).json({ success: false, message: 'Not authorized' });
  }

  res.json({ success: true, booking });
});

// @desc    Cancel booking
// @route   PUT /api/bookings/:id/cancel
exports.cancelBooking = asyncHandler(async (req, res) => {
  const booking = await Booking.findById(req.params.id);
  if (!booking) {
    return res.status(404).json({ success: false, message: 'Booking not found' });
  }

  if (booking.user.toString() !== req.user._id.toString() && req.user.role !== 'admin') {
    return res.status(403).json({ success: false, message: 'Not authorized' });
  }

  if (booking.status === 'cancelled') {
    return res.status(400).json({ success: false, message: 'Booking already cancelled' });
  }

  booking.status = 'cancelled';
  await booking.save();

  res.json({ success: true, booking });
});

// @desc    Get all bookings (admin)
// @route   GET /api/bookings/admin/all
exports.getAllBookings = asyncHandler(async (req, res) => {
  const { status, page = 1, limit = 20 } = req.query;
  const query = {};
  if (status) query.status = status;

  const skip = (Number(page) - 1) * Number(limit);
  const total = await Booking.countDocuments(query);
  const bookings = await Booking.find(query)
    .populate('turf', 'name address')
    .populate('user', 'name email phone')
    .sort({ createdAt: -1 })
    .skip(skip)
    .limit(Number(limit));

  res.json({ success: true, bookings, total, totalPages: Math.ceil(total / Number(limit)) });
});
