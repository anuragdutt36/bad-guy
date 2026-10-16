import React, { useState } from "react";
import { useGoogleLogin } from "@react-oauth/google";
import {
  ShieldAlert,
  ArrowRight,
  Zap,
  ShieldCheck,
  Smartphone,
  Lock,
  ArrowUpRight,
  Sparkles,
  CheckCircle2
} from "lucide-react";

export default function LoginScreen({ onLoginSuccess, onToast }) {
  const [isLoading, setIsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState(null);

  const googleLoginTrigger = useGoogleLogin({
    onSuccess: async (tokenResponse) => {
      setIsLoading(true);
      setErrorMessage(null);
      try {
        const userInfoRes = await fetch("https://www.googleapis.com/oauth2/v3/userinfo", {
          headers: { Authorization: `Bearer ${tokenResponse.access_token}` }
        });
        const googleUser = await userInfoRes.json();

        await onLoginSuccess({
          isDemo: false,
          demoUser: {
            sub: googleUser.sub,
            email: googleUser.email,
            name: googleUser.name,
            picture: googleUser.picture
          }
        });
      } catch (err) {
        setErrorMessage("Authentication error: " + err.message);
        if (onToast) onToast("Sign-in failed: " + err.message);
      } finally {
        setIsLoading(false);
      }
    },
    onError: () => {
      setErrorMessage("Google authentication window closed.");
      if (onToast) onToast("Google sign-in cancelled");
    }
  });



  return (
    <div className="min-h-screen bg-[#F4F1EA] text-[#111111] flex flex-col justify-between selection:bg-[#D4FF00] selection:text-[#111111] bg-[linear-gradient(to_right,#2D2D2D10_1px,transparent_1px),linear-gradient(to_bottom,#2D2D2D10_1px,transparent_1px)] bg-[size:32px_32px]">
      {/* 1. TOP MARQUEE STATUS BAR */}
      <div className="bg-[#111111] text-[#F4F1EA] border-b-2 border-[#2D2D2D] py-2 px-4 font-mono-tech text-xs tracking-wider">
        <div className="max-w-7xl mx-auto flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <span className="w-2 h-2 rounded-full bg-[#D4FF00] animate-ping" />
            <span className="text-[#D4FF00] font-extrabold tracking-tight">BADGUY.</span>
            <span className="text-white/60 hidden sm:inline">• AUTONOMOUS DEBT ENFORCEMENT ENGINE</span>
          </div>
          <div className="flex items-center gap-3 sm:gap-4 text-[#F4F1EA]/80 text-[10px] sm:text-[11px] font-bold">
            <span className="text-[#D4FF00]">UPTIME 99.98%</span>
            <span>•</span>
            <span>DAILY DISPATCH: 10:00 IST</span>
            <span className="hidden md:inline">•</span>
            <span className="hidden md:inline">OAUTH 2.0 ENCRYPTED</span>
          </div>
        </div>
      </div>

      {/* 2. MAIN TWO-COLUMN NEO-BRUTALIST SHOWCASE */}
      <div className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-8 sm:py-12 flex items-center">
        <div className="w-full grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-14 items-center">
          
          {/* LEFT 7 COLS: VALUE PROPOSITION, MANIFESTO & PROTOCOL SPECS */}
          <div className="lg:col-span-7 space-y-6 order-2 lg:order-1">
            <div className="inline-flex items-center gap-2 bg-[#111111] text-[#D4FF00] px-2.5 py-1 border border-[#2D2D2D] font-mono-tech text-[10px] font-extrabold tracking-wider">
              <span className="w-1.5 h-1.5 bg-[#D4FF00] rounded-full" />
              SYSTEM PROTOCOL // ZERO SOCIAL TENSION
            </div>

            <div className="space-y-2">
              <h1 className="font-display text-4xl sm:text-6xl font-black uppercase tracking-tight text-[#111111] leading-[0.95]">
                NEVER CHASE MONEY FROM FRIENDS AGAIN<span className="text-[#FF4D00]">.</span>
              </h1>
              <p className="font-mono-tech text-xs sm:text-sm text-[#111111]/80 leading-relaxed max-w-xl">
                The automated, neutral debt enforcer that handles hostel, flat, and party splits over WhatsApp with 1-tap thermal UPI receipts. Money moves direct to your bank.
              </p>
            </div>

            {/* 3 BRUTALIST FEATURE MODULES */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2">
              <div className="p-3.5 bg-white border-2 border-[#2D2D2D] shadow-[3px_3px_0px_#2D2D2D] space-y-1">
                <div className="flex items-center justify-between text-[#FF4D00]">
                  <Zap className="w-4 h-4 fill-current" />
                  <span className="font-mono-tech text-[9px] font-extrabold">01</span>
                </div>
                <div className="font-display font-extrabold text-xs uppercase text-[#111111]">
                  1-Tap UPI Receipts
                </div>
                <p className="font-mono-tech text-[10px] text-[#111111]/70 leading-normal">
                  Pre-filled payment links sent via WhatsApp with no awkward asking.
                </p>
              </div>

              <div className="p-3.5 bg-white border-2 border-[#2D2D2D] shadow-[3px_3px_0px_#2D2D2D] space-y-1">
                <div className="flex items-center justify-between text-[#111111]">
                  <Smartphone className="w-4 h-4" />
                  <span className="font-mono-tech text-[9px] font-extrabold">02</span>
                </div>
                <div className="font-display font-extrabold text-xs uppercase text-[#111111]">
                  Escalation Matrix
                </div>
                <p className="font-mono-tech text-[10px] text-[#111111]/70 leading-normal">
                  Friendly reminders steadily graduate into firm overdue notices.
                </p>
              </div>

              <div className="p-3.5 bg-white border-2 border-[#2D2D2D] shadow-[3px_3px_0px_#2D2D2D] space-y-1">
                <div className="flex items-center justify-between text-[#00A86B]">
                  <ShieldCheck className="w-4 h-4" />
                  <span className="font-mono-tech text-[9px] font-extrabold">03</span>
                </div>
                <div className="font-display font-extrabold text-xs uppercase text-[#111111]">
                  Zero Platform Fee
                </div>
                <p className="font-mono-tech text-[10px] text-[#111111]/70 leading-normal">
                  100% peer-to-peer bank transfers. Zero wallets and zero middleman cuts.
                </p>
              </div>
            </div>

            {/* LIVE METRICS BAR */}
            <div className="bg-[#111111] p-2.5 sm:p-3 border-2 border-[#2D2D2D] shadow-[3px_3px_0px_#2D2D2D] sm:shadow-[4px_4px_0px_#2D2D2D] grid grid-cols-3 gap-1.5 sm:flex sm:flex-wrap sm:items-center sm:justify-between sm:gap-4 font-mono-tech text-white">
              <div className="flex flex-col sm:flex-row items-center sm:items-center gap-1 sm:gap-3 text-center sm:text-left">
                <div className="text-lg sm:text-2xl font-black text-[#D4FF00]">100%</div>
                <div className="text-[8px] sm:text-[10px] uppercase text-white/70 leading-tight">
                  DIRECT BANK<br className="hidden sm:block" /> TRANSFER
                </div>
              </div>
              <div className="hidden sm:block h-6 w-px bg-white/20" />
              <div className="flex flex-col sm:flex-row items-center sm:items-center gap-1 sm:gap-3 text-center sm:text-left">
                <div className="text-lg sm:text-2xl font-black text-[#FF4D00]">10:00 AM</div>
                <div className="text-[8px] sm:text-[10px] uppercase text-white/70 leading-tight">
                  DAILY DISPATCH<br className="hidden sm:block" /> CADENCE
                </div>
              </div>
              <div className="hidden sm:block h-6 w-px bg-white/20" />
              <div className="flex flex-col sm:flex-row items-center sm:items-center gap-1 sm:gap-3 text-center sm:text-left">
                <div className="text-lg sm:text-2xl font-black text-white">₹0</div>
                <div className="text-[8px] sm:text-[10px] uppercase text-white/70 leading-tight">
                  COMMISSION<br className="hidden sm:block" /> FOREVER
                </div>
              </div>
            </div>
          </div>

          {/* RIGHT 5 COLS: AUTHENTICATION THERMAL RECEIPT */}
          <div className="lg:col-span-5 flex justify-center order-1 lg:order-2">
            <div className="max-w-md w-full relative">
              {/* HARD OFFSET SHADOW */}
              <div className="absolute inset-0 bg-[#2D2D2D] translate-x-2 translate-y-2 sm:translate-x-3 sm:translate-y-3" />

              {/* MAIN RECEIPT CARD */}
              <div className="relative bg-white border-2 border-[#2D2D2D] overflow-hidden">
                {/* JAGGED TOP EDGE */}
                <div className="h-3.5 receipt-jagged-top bg-[#111111] border-b-2 border-[#2D2D2D]" />

                {/* THERMAL HEADER */}
                <div className="bg-white p-4 sm:p-6 pb-3 sm:pb-4 text-center border-b-2 border-dashed border-[#2D2D2D]/30 space-y-1">
                  <div className="flex items-center justify-center gap-1.5 font-mono-tech text-[10px] font-extrabold uppercase text-[#111111]/60 tracking-wider">
                    <span>TERMINAL #001</span>
                    <span>•</span>
                    <span className="text-[#00A86B]">ONLINE</span>
                  </div>
                  <h2 className="font-display text-3xl sm:text-5xl font-black uppercase tracking-tight text-[#111111]">
                    BADGUY<span className="text-[#FF4D00]">.</span>
                  </h2>
                  <div className="font-mono-tech text-[11px] tracking-[0.2em] font-extrabold uppercase text-[#111111]/70">
                    AUTHENTICATION GATEWAY
                  </div>
                </div>

                {/* RECEIPT SPECIFICATION TABLE */}
                <div className="bg-[#FBF9F5] p-5 space-y-4 font-mono-tech">
                  <div className="bg-white p-3 border border-[#2D2D2D] space-y-1.5 text-[11px]">
                    <div className="flex justify-between">
                      <span className="text-[#111111]/60 uppercase">IDENTITY:</span>
                      <span className="font-extrabold">GOOGLE OAUTH 2.0</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-[#111111]/60 uppercase">SECURITY:</span>
                      <span className="font-extrabold text-[#00A86B]">256-BIT ENCRYPTED</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-[#111111]/60 uppercase">WALLET TYPE:</span>
                      <span className="font-extrabold">NON-CUSTODIAL UPI</span>
                    </div>
                  </div>

                  {errorMessage && (
                    <div className="bg-[#FF4D00] text-white p-3 border-2 border-[#2D2D2D] text-xs font-bold flex items-center gap-2 shadow-[2px_2px_0px_#2D2D2D]">
                      <ShieldAlert className="w-4 h-4 shrink-0" />
                      <span>{errorMessage}</span>
                    </div>
                  )}

                  {/* PRIMARY ACTION: GOOGLE SIGN-IN */}
                  <div className="space-y-2 pt-1">
                    <button
                      type="button"
                      onClick={() => googleLoginTrigger()}
                      disabled={isLoading}
                      className="w-full brutal-btn bg-white hover:bg-[#D4FF00] text-[#111111] border-2 border-[#2D2D2D] py-3.5 px-4 text-xs sm:text-sm font-extrabold uppercase flex items-center justify-center gap-3 cursor-pointer shadow-[4px_4px_0px_#2D2D2D] active:translate-x-1 active:translate-y-1 active:shadow-none transition-all"
                    >
                      <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24">
                        <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"/>
                        <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"/>
                        <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z"/>
                        <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z"/>
                      </svg>
                      <span>{isLoading ? "AUTHENTICATING..." : "CONTINUE WITH GOOGLE"}</span>
                      <ArrowRight className="w-4 h-4 ml-auto text-[#111111]" />
                    </button>


                  </div>

                  {/* SECURITY NOTICE */}
                  <div className="flex items-center justify-between text-[10px] text-[#111111]/70 font-semibold px-1">
                    <span className="flex items-center gap-1">
                      <Lock className="w-3 h-3 text-[#00A86B]" />
                      NO PASSWORDS STORED
                    </span>
                    <span>SESSION: SECURE</span>
                  </div>

                  {/* BARCODE STAMP */}
                  <div className="pt-2 border-t border-dashed border-[#2D2D2D]/30">
                    <div className="flex justify-between items-center h-6 gap-0.5 overflow-hidden">
                      {[2, 1, 3, 1, 4, 2, 1, 3, 2, 1, 4, 1, 2, 3, 1, 2, 4, 1, 3, 2, 1, 3, 1, 2, 4, 2, 1, 3, 2, 4, 1].map((w, i) => (
                        <div key={i} className="bg-[#111111] h-full" style={{ width: `${w * 2}px` }} />
                      ))}
                    </div>
                    <div className="flex justify-between text-[9px] text-[#111111]/60 mt-1 uppercase font-bold tracking-wider">
                      <span>REF: AUTH // 2026</span>
                      <span>1-TAP UPI VERIFIED</span>
                    </div>
                  </div>
                </div>

                {/* JAGGED BOTTOM EDGE */}
                <div className="h-3.5 receipt-jagged-bottom bg-[#111111] border-t-2 border-[#2D2D2D]" />
              </div>
            </div>
          </div>

        </div>
      </div>

      {/* 3. MINIMALIST FOOTER */}
      <footer className="border-t border-[#2D2D2D]/20 py-3 px-4 bg-[#F4F1EA]/80 backdrop-blur-sm text-center font-mono-tech text-[10px] text-[#111111]/60 uppercase tracking-widest flex flex-wrap items-center justify-center gap-4">
        <span>BADGUY. // THE NEUTRAL DEBT ENFORCER</span>
        <span>•</span>
        <span>DESIGNED FOR ROOMMATES & HOSTELS</span>
        <span>•</span>
        <span>ZERO COMMISSION UPI ESCALATION</span>
      </footer>
    </div>
  );
}
