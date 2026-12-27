import React, { useEffect, useRef, useState } from 'react';

export default function VoiceInputButton({
  label = 'Speak Items (AI)',
  busy = false,
  disabled = false,
  onAudioCaptured,
  onTextSubmit,
  onError,
  compact = false,
}) {
  const [recording, setRecording] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const [showTextFallback, setShowTextFallback] = useState(false);
  const [textVal, setTextVal] = useState('');

  const recorderRef = useRef(null);
  const streamRef = useRef(null);
  const chunksRef = useRef([]);
  const timerRef = useRef(null);

  useEffect(() => {
    return () => {
      clearInterval(timerRef.current);
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
      }
    };
  }, []);

  const stopRecording = () => {
    clearInterval(timerRef.current);
    if (recorderRef.current && recorderRef.current.state !== 'inactive') {
      recorderRef.current.stop();
    }
    setRecording(false);
  };

  const startRecording = async () => {
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      setShowTextFallback(true);
      onError?.('Microphone not supported on this browser. Type in Hinglish below!');
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      chunksRef.current = [];

      const candidates = [
        'audio/webm;codecs=opus',
        'audio/webm',
        'audio/mp4',
        'audio/ogg',
      ];
      const mimeType = candidates.find((m) => MediaRecorder.isTypeSupported?.(m));
      const recorder = mimeType
        ? new MediaRecorder(stream, { mimeType })
        : new MediaRecorder(stream);

      recorder.ondataavailable = (e) => {
        if (e.data && e.data.size > 0) chunksRef.current.push(e.data);
      };

      recorder.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
        const finalBlob = new Blob(chunksRef.current, {
          type: recorder.mimeType || 'audio/webm',
        });
        if (finalBlob.size < 400) {
          onError?.('No audio captured. Please hold/speak clearly and try again.');
          return;
        }
        onAudioCaptured?.(finalBlob);
      };

      recorderRef.current = recorder;
      recorder.start();
      setSeconds(0);
      setRecording(true);
      timerRef.current = setInterval(() => {
        setSeconds((s) => {
          if (s >= 29) {
            stopRecording();
            return 30;
          }
          return s + 1;
        });
      }, 1000);
    } catch (err) {
      onError?.('Microphone permission denied. Allow mic access or use Type Hinglish.');
      setShowTextFallback(true);
    }
  };

  const handleTextSend = (e) => {
    e.preventDefault();
    if (!textVal.trim()) return;
    onTextSubmit?.(textVal.trim());
    setTextVal('');
    setShowTextFallback(false);
  };

  return (
    <div style={{ display: 'inline-flex', flexDirection: 'column', gap: '6px' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
        <button
          type="button"
          className={`btn btn-sm ${recording ? 'btn-danger' : 'btn-primary'}`}
          disabled={disabled || busy}
          onClick={recording ? stopRecording : startRecording}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '6px',
            whiteSpace: 'nowrap',
          }}
        >
          <svg
            width="15"
            height="15"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3Z" />
            <path d="M19 10v2a7 7 0 0 1-14 0v-2" />
            <line x1="12" y1="19" x2="12" y2="22" />
          </svg>
          {busy
            ? 'AI Reading...'
            : recording
            ? `Stop & Add (${seconds}s)`
            : label}
        </button>

        {onTextSubmit && !compact && !recording && (
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            style={{ fontSize: '0.76rem', padding: '4px 7px' }}
            onClick={() => setShowTextFallback((v) => !v)}
            title="Type Hinglish command for AI if you don't have a mic"
          >
            {showTextFallback ? 'Hide' : 'Type AI'}
          </button>
        )}
      </div>

      {showTextFallback && (
        <form onSubmit={handleTextSend} style={{ display: 'flex', gap: '6px' }}>
          <input
            className="input-control"
            style={{ padding: '6px 9px', fontSize: '0.82rem', minWidth: '220px' }}
            placeholder='e.g. "2 Apex 20 Ltr, 5 CPVC elbow 3/4"'
            value={textVal}
            onChange={(e) => setTextVal(e.target.value)}
            autoFocus
          />
          <button type="submit" className="btn btn-primary btn-sm" disabled={busy}>
            Add
          </button>
        </form>
      )}
    </div>
  );
}