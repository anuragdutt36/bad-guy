const mongoose = require('mongoose');

const debtorSchema = new mongoose.Schema({
  name: {
    type: String,
    required: true
  },
  phone: {
    type: String,
    required: true
  },
  amount: {
    type: Number,
    required: true
  },
  status: {
    type: String,
    enum: ['unpaid', 'claimed_paid', 'paid'],
    default: 'unpaid'
  },
  daysPending: {
    type: Number,
    default: 1
  },
  lastNotifiedAt: {
    type: Date,
    default: Date.now
  },
  utrNote: {
    type: String,
    default: ''
  }
});

const billSchema = new mongoose.Schema({
  userId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true,
    index: true
  },
  payerName: {
    type: String,
    required: true
  },
  payerPhone: {
    type: String,
    default: ''
  },
  upiId: {
    type: String,
    required: true
  },
  title: {
    type: String,
    required: true
  },
  totalAmount: {
    type: Number,
    required: true
  },
  payerCountIncluded: {
    type: Boolean,
    default: true
  },
  settlementMode: {
    type: String,
    enum: ['whatsapp_reply', 'website_login'],
    default: 'whatsapp_reply'
  },
  createdAt: {
    type: Date,
    default: Date.now
  },
  debtors: [debtorSchema]
});

module.exports = mongoose.model('Bill', billSchema);
