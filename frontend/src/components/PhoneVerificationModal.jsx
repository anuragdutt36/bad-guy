import React, { useState, useEffect } from 'react';
import {
  Zap,
  ArrowRight,
  ShieldCheck,
  CheckCircle2,
  RotateCcw,
  LogOut,
  X,
  ArrowLeft
} from 'lucide-react';
import { sendWhatsappOtpApi, verifyWhatsappOtpApi } from '../api.js';

export default function PhoneVerificationModal({
  isOpen = true,
  currentUser,
  onVerificationSuccess,
  onLogout,
  onClose,
  canClose = false
}) {
  const [step, setStep] = useState(1); // 1: Enter Phone, 2: Enter OTP
  const [phone, setPhone] = useState(currentUser?.phone ? currentUser.phone.replace(/[^0-9]/g, '').slice(-10) : '');
  const [upiId, setUpiId] = useState(currentUser?.defaultUpiId || '');
  const [otpCode, setOtpCode] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [successMessage, setSuccessMessage] = useState('');
  const [countdown, setCountdown] = useState(300); // 5 minutes

  // Reset countdown on entering step 2
  useEffect(() => {
    let timer = null;
    if (step === 2 && countdown > 0) {
      timer = setInterval(() => {
        setCountdown((c) => (c > 0 ? c - 1 : 0));
      }, 1000);
    }
    return () => {
      if (timer) clearInterval(timer);
    };
  }, [step, countdown]);

  if (isOpen === false) return null;

  const formatTimer = (sec) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${m}:${s < 10 ? '0' : ''}${s}`;
  };

  const handleSendOtp = async (e) => {
    if (e) e.preventDefault();
    const cleanDigits = phone.replace(/[^0-9]/g, '');
    if (cleanDigits.length !== 10) {
      setErrorMessage('Please enter a valid 10-digit Indian WhatsApp mobile number.');
      return;
    }

    setIsLoading(true);
    setErrorMessage('');
    setSuccessMessage('');

    try {
      const res = await sendWhatsappOtpApi({ phone: cleanDigits, defaultUpiId: upiId.trim() });
      if (res && res.success) {
        setSuccessMessage('6-digit verification code sent to your WhatsApp!');
        setStep(2);
        setCountdown(300);
      } else {
        setErrorMessage(res.error || 'Failed to send WhatsApp verification code.');
      }
    } catch (err) {
      setErrorMessage(err.message || 'Error connecting to WhatsApp verification gateway.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleVerifyOtp = async (e) => {
    if (e) e.preventDefault();
    const cleanDigits = phone.replace(/[^0-9]/g, '');
    if (otpCode.trim().length !== 6) {
      setErrorMessage('Please enter the 6-digit code received on WhatsApp.');
      return;
    }

    setIsLoading(true);
    setErrorMessage('');
    setSuccessMessage('');

    try {
      const res = await verifyWhatsappOtpApi({
        phone: cleanDigits,
        otpCode: otpCode.trim(),
        defaultUpiId: upiId.trim()
      });
      if (res && res.success) {
        setSuccessMessage('Mobile number verified successfully!');
        setTimeout(() => {
          if (onVerificationSuccess) onVerificationSuccess(res.user);
        }, 500);
      } else {
        setErrorMessage(res.error || 'Invalid or expired OTP code.');
      }
    } catch (err) {
      setErrorMessage(err.message || 'OTP verification failed.');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/85 flex items-center justify-center p-3 sm:p-4 overflow-y-auto selection:bg-[#D4FF00] selection:text-[#111111]">
      <div className="relative bg-white border-4 border-[#2D2D2D] shadow-[6px_6px_0px_#2D2D2D] max-w-md w-full overflow-hidden my-4">
        <div className="h-2.5 receipt-jagged-top bg-[#111111] border-b-2 border-[#2D2D2D]" />

        {/* MODAL HEADER */}
        <div className="bg-[#111111] text-white p-4 border-b-2 border-[#2D2D2D]">
          <div className="flex flex-wrap items-center justify-between gap-1.5 mb-1.5">
            <span className="bg-[#D4FF00] text-[#111111] px-1.5 py-0.2 font-mono-tech text-[9px] font-extrabold uppercase border border-[#2D2D2D] flex items-center gap-1">
              <span className="w-1.5 h-1.5 rounded-full bg-[#111111] animate-ping" />
              WHATSAPP OTP VERIFICATION
            </span>
            <div className="flex items-center gap-1.5">
              {onLogout && (
                <button
                  type="button"
                  onClick={onLogout}
                  className="bg-transparent hover:bg-[#FF4D00] text-white px-2 py-0.5 border border-white font-mono-tech text-[10px] font-extrabold uppercase flex items-center gap-1 cursor-pointer transition-colors"
                >
                  <LogOut className="w-3 h-3 text-[#D4FF00]" />
                  <span>BACK TO LOGIN</span>
                </button>
              )}
              {canClose && onClose && (
                <button type="button" onClick={onClose} className="bg-[#FF4D00] hover:bg-black text-white p-1 border border-white cursor-pointer">
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>

          <h2 className="font-display text-lg sm:text-2xl font-extrabold uppercase text-white leading-tight">
            BADGUY. // <span className="text-[#D4FF00]">VERIFY WHATSAPP PHONE</span>
          </h2>
        </div>

        {errorMessage && (
          <div className="bg-[#FF4D00] text-white border-b-2 border-[#2D2D2D] p-2.5 font-mono-tech text-xs font-bold flex items-center gap-1.5">
            <span>⚠️</span>
            <span>{errorMessage}</span>
          </div>
        )}
        {successMessage && (
          <div className="bg-[#00E599] text-[#111111] border-b-2 border-[#2D2D2D] p-2.5 font-mono-tech text-xs font-bold flex items-center gap-1.5">
            <span>✓</span>
            <span>{successMessage}</span>
          </div>
        )}

        {/* STEP 1 */}
        {step === 1 && (
          <form onSubmit={handleSendOtp} className="p-4 space-y-4 bg-[#F4F1EA]">
            <div>
              <label className="block font-mono-tech text-xs font-extrabold uppercase mb-1 text-[#111111]">
                WHATSAPP MOBILE NUMBER (+91) *
              </label>
              <div className="flex">
                <span className="inline-flex items-center px-2.5 bg-[#111111] text-[#D4FF00] border-2 border-r-0 border-[#2D2D2D] font-mono-tech text-xs font-extrabold select-none">
                  +91
                </span>
                <input
                  type="tel"
                  required
                  autoFocus
                  maxLength={10}
                  placeholder="9876543210"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value.replace(/[^0-9]/g, '').slice(0, 10))}
                  className="w-full bg-white border-2 border-[#2D2D2D] px-3 py-2 font-mono-tech text-xs font-bold text-[#111111] focus:outline-none focus:bg-[#FFF8D6]"
                />
              </div>
            </div>

            <div>
              <label className="block font-mono-tech text-xs font-extrabold uppercase mb-1 text-[#111111]">
                DEFAULT RECEIVING UPI VPA
              </label>
              <input
                type="text"
                placeholder="e.g. name@okhdfcbank"
                value={upiId}
                onChange={(e) => setUpiId(e.target.value)}
                className="w-full bg-white border-2 border-[#2D2D2D] px-3 py-2 font-mono-tech text-xs font-bold text-[#111111] focus:outline-none focus:bg-[#FFF8D6]"
              />
            </div>

            <button
              type="submit"
              disabled={isLoading || phone.length !== 10}
              className={`w-full brutal-btn py-3 px-3 font-mono-tech text-xs font-extrabold uppercase flex items-center justify-center gap-1.5 border-2 border-[#2D2D2D] cursor-pointer shadow-[3px_3px_0px_#2D2D2D] ${
                phone.length === 10 ? 'bg-[#D4FF00] hover:bg-[#cbf500] text-[#111111]' : 'bg-gray-200 text-gray-500 cursor-not-allowed'
              }`}
            >
              <Zap className="w-3.5 h-3.5 fill-current" />
              <span>{isLoading ? 'DISPATCHING...' : 'DISPATCH 6-DIGIT CODE'}</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>

            <div className="pt-2 border-t border-[#2D2D2D]/20 flex items-center justify-between text-xs font-mono-tech">
              {onLogout && (
                <button type="button" onClick={onLogout} className="hover:underline text-[#FF4D00] font-extrabold flex items-center gap-1 cursor-pointer">
                  <LogOut className="w-3 h-3 stroke-[2.5]" />
                  <span>← CANCEL &amp; BACK TO LOGIN</span>
                </button>
              )}
              {canClose && onClose && (
                <button type="button" onClick={onClose} className="hover:underline text-[#111111] font-bold cursor-pointer">
                  SKIP
                </button>
              )}
            </div>
          </form>
        )}

        {/* STEP 2 */}
        {step === 2 && (
          <form onSubmit={handleVerifyOtp} className="p-4 space-y-4 bg-[#F4F1EA]">
            <div className="bg-[#111111] text-[#F4F1EA] p-3 border-2 border-[#2D2D2D] flex items-center justify-between font-mono-tech">
              <div>
                <div className="text-[9px] font-bold uppercase text-[#D4FF00]">
                  DISPATCHED VIA WHATSAPP
                </div>
                <div className="text-xs font-extrabold mt-0.5">
                  +91 {phone}
                </div>
              </div>
              <div className="text-right text-xs">
                <div className="text-[#F4F1EA]/60 text-[9px]">EXPIRES</div>
                <div className={`font-extrabold text-xs ${countdown < 60 ? 'text-[#FF4D00]' : 'text-[#D4FF00]'}`}>
                  {formatTimer(countdown)}
                </div>
              </div>
            </div>

            <div>
              <label className="block font-mono-tech text-xs font-extrabold uppercase mb-1 text-[#111111]">
                ENTER 6-DIGIT CODE
              </label>
              <input
                type="text"
                required
                autoFocus
                maxLength={6}
                inputMode="numeric"
                pattern="[0-9]*"
                placeholder="• • • • • •"
                value={otpCode}
                onChange={(e) => setOtpCode(e.target.value.replace(/[^0-9]/g, '').slice(0, 6))}
                className="w-full bg-white border-2 border-[#2D2D2D] py-2.5 px-3 font-mono-tech text-2xl font-extrabold text-center tracking-[0.3em] text-[#111111] focus:outline-none focus:bg-[#FFF8D6]"
              />
            </div>

            <button
              type="submit"
              disabled={isLoading || otpCode.length !== 6 || countdown <= 0}
              className={`w-full brutal-btn py-3 px-3 font-mono-tech text-xs font-extrabold uppercase flex items-center justify-center gap-1.5 border-2 border-[#2D2D2D] cursor-pointer shadow-[3px_3px_0px_#2D2D2D] ${
                otpCode.length === 6 && countdown > 0 ? 'bg-[#D4FF00] hover:bg-[#cbf500] text-[#111111]' : 'bg-gray-200 text-gray-500 cursor-not-allowed'
              }`}
            >
              <CheckCircle2 className="w-3.5 h-3.5 stroke-[2.5]" />
              <span>{isLoading ? 'VERIFYING...' : 'VERIFY & SYNC LEDGER'}</span>
            </button>

            <div className="pt-2 border-t border-[#2D2D2D]/20 flex flex-wrap items-center justify-between gap-2 text-xs font-mono-tech">
              <button
                type="button"
                onClick={() => { setStep(1); setErrorMessage(''); setSuccessMessage(''); }}
                className="hover:underline text-[#111111] font-bold flex items-center gap-1 cursor-pointer"
              >
                <ArrowLeft className="w-3 h-3" />
                CHANGE
              </button>

              {onLogout && (
                <button type="button" onClick={onLogout} className="hover:underline text-[#FF4D00] font-extrabold flex items-center gap-1 cursor-pointer">
                  <LogOut className="w-3 h-3" />
                  LOGIN
                </button>
              )}

              <button type="button" disabled={isLoading} onClick={handleSendOtp} className="hover:underline text-[#111111] font-extrabold flex items-center gap-1 cursor-pointer">
                <RotateCcw className="w-3 h-3" />
                RESEND
              </button>
            </div>
          </form>
        )}

        <div className="h-2.5 receipt-jagged-bottom bg-[#111111] border-t-2 border-[#2D2D2D]" />
      </div>
    </div>
  );
}
