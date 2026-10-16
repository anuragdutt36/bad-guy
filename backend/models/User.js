const mongoose = require('mongoose');

const userSchema = new mongoose.Schema({
  googleId: {
    type: String,
    required: true,
    unique: true,
    index: true
  },
  name: {
    type: String,
    required: true
  },
  email: {
    type: String,
    required: true
  },
  avatar: {
    type: String,
    default: ''
  },
  defaultUpiId: {
    type: String,
    default: ''
  },
  phone: {
    type: String,
    default: '',
    index: true
  },
  isPhoneVerified: {
    type: Boolean,
    default: false
  },
  otpCode: {
    type: String,
    default: ''
  },
  otpExpiresAt: {
    type: Date
  },
  createdAt: {
    type: Date,
    default: Date.now
  }
});

module.exports = mongoose.model('User', userSchema);
