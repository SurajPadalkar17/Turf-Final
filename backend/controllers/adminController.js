const User = require('../models/User');
const Turf = require('../models/Turf');
const Booking = require('../models/Booking');
const Payment = require('../models/Payment');
const Review = require('../models/Review');
const { asyncHandler } = require('../utils/helpers');

// @desc    Get admin dashboard stats
// @route   GET /api/admin/stats
exports.getStats = asyncHandler(async (req, res) => {
  const [totalUsers, totalTurfs, totalBookings, totalReviews] = await Promise.all([
    User.countDocuments(),
    Turf.countDocuments(),
    Booking.countDocuments(),
    Review.countDocuments(),
  ]);

  const revenueAgg = await Booking.aggregate([
    { $match: { status: { $in: ['confirmed', 'completed'] } } },
    { $group: { _id: null, total: { $sum: '$totalAmount' } } },
  ]);
  const totalRevenue = revenueAgg.length > 0 ? revenueAgg[0].total : 0;

  const bookingsByStatus = await Booking.aggregate([
    { $group: { _id: '$status', count: { $sum: 1 } } },
  ]);

  const recentBookings = await Booking.find()
    .populate('turf', 'name')
    .populate('user', 'name email')
    .sort({ createdAt: -1 })
    .limit(5);

  const recentUsers = await User.find()
    .sort({ createdAt: -1 })
    .limit(5)
    .select('name email role createdAt');

  // Monthly revenue (last 6 months)
  const sixMonthsAgo = new Date();
  sixMonthsAgo.setMonth(sixMonthsAgo.getMonth() - 6);
  const monthlyRevenue = await Booking.aggregate([
    { $match: { status: { $in: ['confirmed', 'completed'] }, createdAt: { $gte: sixMonthsAgo } } },
    {
      $group: {
        _id: { year: { $year: '$createdAt' }, month: { $month: '$createdAt' } },
        revenue: { $sum: '$totalAmount' },
        count: { $sum: 1 },
      },
    },
    { $sort: { '_id.year': 1, '_id.month': 1 } },
  ]);

  res.json({
    success: true,
    stats: {
      totalUsers,
      totalTurfs,
      totalBookings,
      totalReviews,
      totalRevenue,
      bookingsByStatus: bookingsByStatus.reduce((acc, b) => { acc[b._id] = b.count; return acc; }, {}),
      recentBookings,
      recentUsers,
      monthlyRevenue,
    },
  });
});

// @desc    Get all users
// @route   GET /api/admin/users
exports.getUsers = asyncHandler(async (req, res) => {
  const { search, role, page = 1, limit = 20 } = req.query;
  const query = {};

  if (search) {
    query.$or = [
      { name: new RegExp(search, 'i') },
      { email: new RegExp(search, 'i') },
    ];
  }
  if (role) query.role = role;

  const skip = (Number(page) - 1) * Number(limit);
  const total = await User.countDocuments(query);
  const users = await User.find(query)
    .sort({ createdAt: -1 })
    .skip(skip)
    .limit(Number(limit))
    .select('-password');

  res.json({ success: true, users, total, totalPages: Math.ceil(total / Number(limit)), page: Number(page) });
});

// @desc    Update user role
// @route   PUT /api/admin/users/:id/role
exports.updateUserRole = asyncHandler(async (req, res) => {
  const { role } = req.body;
  if (!['user', 'admin'].includes(role)) {
    return res.status(400).json({ success: false, message: 'Invalid role' });
  }

  const user = await User.findByIdAndUpdate(req.params.id, { role }, { new: true }).select('-password');
  if (!user) {
    return res.status(404).json({ success: false, message: 'User not found' });
  }

  res.json({ success: true, user });
});

// @desc    Delete user
// @route   DELETE /api/admin/users/:id
exports.deleteUser = asyncHandler(async (req, res) => {
  const user = await User.findById(req.params.id);
  if (!user) {
    return res.status(404).json({ success: false, message: 'User not found' });
  }

  if (user.role === 'admin') {
    return res.status(400).json({ success: false, message: 'Cannot delete an admin user' });
  }

  await User.findByIdAndDelete(req.params.id);
  res.json({ success: true, message: 'User deleted' });
});

// @desc    Update booking status
// @route   PUT /api/admin/bookings/:id/status
exports.updateBookingStatus = asyncHandler(async (req, res) => {
  const { status } = req.body;
  if (!['pending', 'confirmed', 'cancelled', 'completed'].includes(status)) {
    return res.status(400).json({ success: false, message: 'Invalid status' });
  }

  const booking = await Booking.findByIdAndUpdate(req.params.id, { status }, { new: true })
    .populate('turf', 'name address')
    .populate('user', 'name email phone');

  if (!booking) {
    return res.status(404).json({ success: false, message: 'Booking not found' });
  }

  res.json({ success: true, booking });
});

// @desc    Get all reviews (admin)
// @route   GET /api/admin/reviews
exports.getReviews = asyncHandler(async (req, res) => {
  const { page = 1, limit = 20 } = req.query;
  const skip = (Number(page) - 1) * Number(limit);
  const total = await Review.countDocuments();

  const reviews = await Review.find()
    .populate('user', 'name email avatar')
    .populate('turf', 'name address')
    .sort({ createdAt: -1 })
    .skip(skip)
    .limit(Number(limit));

  res.json({ success: true, reviews, total, totalPages: Math.ceil(total / Number(limit)) });
});

// @desc    Delete review (admin)
// @route   DELETE /api/admin/reviews/:id
exports.deleteReview = asyncHandler(async (req, res) => {
  const review = await Review.findById(req.params.id);
  if (!review) {
    return res.status(404).json({ success: false, message: 'Review not found' });
  }

  const turfId = review.turf;
  await Review.findByIdAndDelete(req.params.id);
  await Review.calculateAverageRating(turfId);

  res.json({ success: true, message: 'Review deleted' });
});
