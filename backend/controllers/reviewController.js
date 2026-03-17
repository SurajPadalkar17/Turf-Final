const Review = require('../models/Review');
const Booking = require('../models/Booking');
const { asyncHandler } = require('../utils/helpers');

// @desc    Get reviews for a turf
// @route   GET /api/reviews/turf/:turfId
exports.getTurfReviews = asyncHandler(async (req, res) => {
  const { page = 1, limit = 10 } = req.query;
  const skip = (Number(page) - 1) * Number(limit);

  const total = await Review.countDocuments({ turf: req.params.turfId });
  const reviews = await Review.find({ turf: req.params.turfId })
    .populate('user', 'name avatar')
    .sort({ createdAt: -1 })
    .skip(skip)
    .limit(Number(limit));

  res.json({ success: true, reviews, total, totalPages: Math.ceil(total / Number(limit)) });
});

// @desc    Create a review
// @route   POST /api/reviews
exports.createReview = asyncHandler(async (req, res) => {
  const { turfId, rating, comment } = req.body;

  // Check if user has booked this turf
  const hasBooked = await Booking.findOne({
    user: req.user._id,
    turf: turfId,
    status: { $in: ['confirmed', 'completed'] },
  });

  if (!hasBooked) {
    return res.status(400).json({
      success: false,
      message: 'You can only review turfs you have booked',
    });
  }

  // Check for existing review
  const existing = await Review.findOne({ user: req.user._id, turf: turfId });
  if (existing) {
    return res.status(400).json({ success: false, message: 'You have already reviewed this turf' });
  }

  const review = await Review.create({
    user: req.user._id,
    turf: turfId,
    rating,
    comment,
  });

  await review.populate('user', 'name avatar');

  res.status(201).json({ success: true, review });
});

// @desc    Delete review
// @route   DELETE /api/reviews/:id
exports.deleteReview = asyncHandler(async (req, res) => {
  const review = await Review.findById(req.params.id);
  if (!review) {
    return res.status(404).json({ success: false, message: 'Review not found' });
  }

  if (review.user.toString() !== req.user._id.toString() && req.user.role !== 'admin') {
    return res.status(403).json({ success: false, message: 'Not authorized' });
  }

  const turfId = review.turf;
  await Review.findByIdAndDelete(req.params.id);

  // Recalculate rating
  await Review.calculateAverageRating(turfId);

  res.json({ success: true, message: 'Review deleted' });
});
