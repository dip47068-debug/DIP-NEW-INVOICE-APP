import React, { useRef, useState, useEffect } from 'react';
import { SquarePen, RotateCcw, Check, Sparkles } from 'lucide-react';

interface SignaturePadProps {
  label: string;
  initialValue?: string;
  onSave: (signatureDataUrl: string) => void;
  onClose: () => void;
}

export default function SignaturePad({ label, initialValue, onSave, onClose }: SignaturePadProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [isDrawing, setIsDrawing] = useState(false);
  const [useText, setUseText] = useState(!initialValue || !initialValue.startsWith('data:image'));
  const [textSignature, setTextSignature] = useState(
    initialValue && !initialValue.startsWith('data:image') ? initialValue : ''
  );
  const [fontStyle, setFontStyle] = useState<'font-sign-1' | 'font-sign-2' | 'font-sign-3'>('font-sign-1');

  // We will inject handwritten fonts onto the document head for signature styling
  useEffect(() => {
    if (!document.getElementById('sig-fonts')) {
      const style = document.createElement('style');
      style.id = 'sig-fonts';
      style.innerHTML = `
        @import url('https://fonts.googleapis.com/css2?family=Caveat:wght@600&family=Great+Vibes&family=Sacramento&display=swap');
        .font-sign-1 { font-family: 'Caveat', cursive; }
        .font-sign-2 { font-family: 'Great Vibes', cursive; }
        .font-sign-3 { font-family: 'Sacramento', cursive; }
      `;
      document.head.appendChild(style);
    }
  }, []);

  const startDrawing = (e: React.MouseEvent<HTMLCanvasElement> | React.TouchEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.strokeStyle = '#1e3a8a'; // Deep blue signature
    ctx.lineWidth = 3;
    ctx.lineCap = 'round';

    const rect = canvas.getBoundingClientRect();
    let clientX = 0;
    let clientY = 0;

    if ('touches' in e) {
      clientX = e.touches[0].clientX;
      clientY = e.touches[0].clientY;
    } else {
      clientX = e.clientX;
      clientY = e.clientY;
    }

    ctx.beginPath();
    ctx.moveTo(clientX - rect.left, clientY - rect.top);
    setIsDrawing(true);
  };

  const draw = (e: React.MouseEvent<HTMLCanvasElement> | React.TouchEvent<HTMLCanvasElement>) => {
    if (!isDrawing) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const rect = canvas.getBoundingClientRect();
    let clientX = 0;
    let clientY = 0;

    if ('touches' in e) {
      if (e.touches.length === 0) return;
      clientX = e.touches[0].clientX;
      clientY = e.touches[0].clientY;
    } else {
      clientX = e.clientX;
      clientY = e.clientY;
    }

    ctx.lineTo(clientX - rect.left, clientY - rect.top);
    ctx.stroke();
  };

  const stopDrawing = () => {
    setIsDrawing(false);
  };

  const clearCanvas = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
  };

  const handleSave = () => {
    if (useText) {
      if (textSignature.trim()) {
        onSave(textSignature);
      } else {
        onSave('');
      }
    } else {
      const canvas = canvasRef.current;
      if (canvas) {
        // Check if canvas is empty
        const ctx = canvas.getContext('2d');
        if (ctx) {
          const buffer = new Uint32Array(ctx.getImageData(0, 0, canvas.width, canvas.height).data.buffer);
          const hasContent = buffer.some(color => color !== 0);
          if (hasContent) {
            onSave(canvas.toDataURL('image/png'));
          } else {
            onSave('');
          }
        }
      }
    }
  };

  return (
    <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 z-50">
      <div className="bg-white rounded-2xl w-full max-w-md shadow-2xl border border-slate-100 overflow-hidden loader-anim">
        {/* Header */}
        <div className="bg-blue-600 px-6 py-4 text-white flex items-center justify-between">
          <div className="flex items-center gap-2">
            <SquarePen className="w-5 h-5" />
            <h3 className="font-semibold">{label}</h3>
          </div>
          <button 
            type="button"
            onClick={onClose}
            className="text-white/80 hover:text-white transition-colors"
          >
            ✕
          </button>
        </div>

        {/* Option Selectors */}
        <div className="flex border-b border-slate-100">
          <button
            type="button"
            onClick={() => setUseText(true)}
            className={`flex-1 py-3 text-sm font-medium transition-colors ${
              useText 
                ? 'text-blue-600 border-b-2 border-blue-600 bg-blue-50/30' 
                : 'text-slate-500 hover:text-slate-800'
            }`}
          >
            Keyboard Typing
          </button>
          <button
            type="button"
            onClick={() => setUseText(false)}
            className={`flex-1 py-3 text-sm font-medium transition-colors ${
              !useText 
                ? 'text-blue-600 border-b-2 border-blue-600 bg-blue-50/30' 
                : 'text-slate-500 hover:text-slate-800'
            }`}
          >
            Digital Draw Pad
          </button>
        </div>

        {/* Content */}
        <div className="p-6">
          {useText ? (
            <div className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-500 uppercase tracking-wider mb-2">
                  Type Owner/Authorized Name
                </label>
                <input
                  type="text"
                  value={textSignature}
                  onChange={(e) => setTextSignature(e.target.value)}
                  placeholder="Enter name (e.g. Aman Sharma)"
                  maxLength={40}
                  className="w-full px-4 py-3 border border-slate-200 rounded-xl focus:ring-2 focus:ring-blue-600/20 focus:border-blue-600 text-slate-800 placeholder-slate-400"
                />
              </div>

              {/* Font Style Options */}
              {textSignature && (
                <div>
                  <label className="block text-xs font-semibold text-slate-500 uppercase tracking-wider mb-2 flex items-center gap-1">
                    <Sparkles className="w-3.5 h-3.5 text-blue-500" />
                    Select Signature Styling Accent
                  </label>
                  <div className="grid grid-cols-3 gap-2">
                    <button
                      type="button"
                      onClick={() => setFontStyle('font-sign-1')}
                      className={`px-3 py-4 border rounded-xl text-center transition-all ${
                        fontStyle === 'font-sign-1'
                          ? 'border-blue-600 bg-blue-50/20 text-blue-700 shadow-xs'
                          : 'border-slate-200 hover:bg-slate-50 text-slate-700'
                      }`}
                    >
                      <div className={`text-2xl font-sign-1 truncate`}>{textSignature}</div>
                      <span className="text-[10px] text-slate-400 font-sans">Elegant</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setFontStyle('font-sign-2')}
                      className={`px-3 py-4 border rounded-xl text-center transition-all ${
                        fontStyle === 'font-sign-2'
                          ? 'border-blue-600 bg-blue-50/20 text-blue-700 shadow-xs'
                          : 'border-slate-200 hover:bg-slate-50 text-slate-700'
                      }`}
                    >
                      <div className={`text-2xl font-sign-2 truncate`}>{textSignature}</div>
                      <span className="text-[10px] text-slate-400 font-sans">Cursive</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setFontStyle('font-sign-3')}
                      className={`px-3 py-4 border rounded-xl text-center transition-all ${
                        fontStyle === 'font-sign-3'
                          ? 'border-blue-600 bg-blue-50/20 text-blue-700 shadow-xs'
                          : 'border-slate-200 hover:bg-slate-50 text-slate-700'
                      }`}
                    >
                      <div className={`text-2xl font-sign-3 truncate`}>{textSignature}</div>
                      <span className="text-[10px] text-slate-400 font-sans">Artistic</span>
                    </button>
                  </div>

                  {/* Font Display Preview */}
                  <div className="mt-4 p-4 bg-slate-50 rounded-xl border border-slate-100 flex items-center justify-center">
                    <span className={`text-3xl text-blue-900 ${fontStyle}`}>
                      {textSignature}
                    </span>
                  </div>
                </div>
              )}
            </div>
          ) : (
            <div className="space-y-3">
              <span className="block text-xs font-semibold text-slate-500 uppercase tracking-wider">
                Draw Your Signature Below
              </span>
              <div className="border-2 border-dashed border-slate-200 rounded-xl overflow-hidden bg-slate-50 cursor-crosshair">
                <canvas
                  id="canvasSignPad"
                  ref={canvasRef}
                  width={380}
                  height={180}
                  className="w-full h-[180px] block touch-none bg-slate-50"
                  onMouseDown={startDrawing}
                  onMouseMove={draw}
                  onMouseUp={stopDrawing}
                  onMouseLeave={stopDrawing}
                  onTouchStart={startDrawing}
                  onTouchMove={draw}
                  onTouchEnd={stopDrawing}
                />
              </div>
              <div className="flex justify-between items-center text-xs text-slate-400">
                <span>Draw nicely with your touch or trackpad.</span>
                <button
                  type="button"
                  onClick={clearCanvas}
                  className="flex items-center gap-1 text-blue-500 hover:text-blue-700 font-semibold px-2 py-1 rounded-sm hover:bg-blue-50 transition-colors"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  Clear Area
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Actions Footer */}
        <div className="bg-slate-50 px-6 py-4 border-t border-slate-100 flex gap-3">
          <button
            type="button"
            onClick={onClose}
            className="flex-1 py-2.5 px-4 border border-slate-200 rounded-xl text-center text-sm font-semibold text-slate-600 bg-white hover:bg-slate-50 transition-colors"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleSave}
            disabled={useText ? !textSignature.trim() : false}
            className="flex-1 py-2.5 px-4 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-sm font-semibold flex items-center justify-center gap-1.5 transition-colors shadow-md shadow-blue-500/10 disabled:opacity-50"
          >
            <Check className="w-4 h-4" />
            Append Signature
          </button>
        </div>
      </div>
    </div>
  );
}
