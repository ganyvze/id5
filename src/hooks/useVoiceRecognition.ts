import { useCallback, useEffect, useRef, useState } from 'react';

interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: {
    length: number;
    [index: number]: {
      isFinal: boolean;
      [index: number]: { transcript: string };
    };
  };
}

interface SpeechRecognitionErrorEventLike {
  error: string;
}

interface SpeechRecognitionLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives?: number;
  onstart: (() => void) | null;
  onend: (() => void) | null;
  onerror: ((event: SpeechRecognitionErrorEventLike) => void) | null;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  start: () => void;
  stop: () => void;
}

function getSpeechRecognitionCtor(): (new () => SpeechRecognitionLike) | null {
  if (typeof window === 'undefined') return null;
  const win = window as unknown as {
    SpeechRecognition?: new () => SpeechRecognitionLike;
    webkitSpeechRecognition?: new () => SpeechRecognitionLike;
  };
  return win.SpeechRecognition || win.webkitSpeechRecognition || null;
}

export function useVoiceRecognition(
  onFinalTranscript: (text: string, alternatives: string[]) => void
) {
  const [supported] = useState<boolean>(() => Boolean(getSpeechRecognitionCtor()));
  const [listening, setListening] = useState(false);
  const [interimText, setInterimText] = useState('');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const shouldRestartRef = useRef(false);
  const callbackRef = useRef(onFinalTranscript);

  useEffect(() => {
    callbackRef.current = onFinalTranscript;
  }, [onFinalTranscript]);

  const stop = useCallback(() => {
    shouldRestartRef.current = false;
    setListening(false);
    setInterimText('');
    try {
      recognitionRef.current?.stop();
    } catch {
      // 忽略重复停止
    }
  }, []);

  const start = useCallback(() => {
    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor) {
      setErrorMessage('当前浏览器不支持 Web Speech 语音识别，建议使用 Chrome / Edge 或使用下方指令输入框。');
      return;
    }

    setErrorMessage(null);
    shouldRestartRef.current = true;

    if (!recognitionRef.current) {
      const rec = new Ctor();
      rec.lang = 'zh-CN';
      rec.continuous = true;
      rec.interimResults = true;
      rec.maxAlternatives = 5;

      rec.onstart = () => {
        setListening(true);
        setErrorMessage(null);
      };

      rec.onresult = (event: SpeechRecognitionEventLike) => {
        let interim = '';
        for (let i = event.resultIndex; i < event.results.length; i += 1) {
          const result = event.results[i];
          const primary = result[0]?.transcript?.trim() ?? '';
          if (result.isFinal && primary) {
            const alts: string[] = [];
            const resObj = result as unknown as { length?: number; [k: number]: { transcript?: string } };
            const len = resObj.length ?? 1;
            for (let j = 0; j < len; j += 1) {
              const t = resObj[j]?.transcript?.trim();
              if (t && !alts.includes(t)) alts.push(t);
            }
            setInterimText('');
            callbackRef.current(primary, alts.length > 0 ? alts : [primary]);
          } else {
            interim += primary;
          }
        }
        if (interim) {
          setInterimText(interim);
        }
      };

      rec.onerror = (event: SpeechRecognitionErrorEventLike) => {
        if (event.error === 'not-allowed' || event.error === 'service-not-allowed') {
          setErrorMessage('未获得麦克风权限，请在浏览器地址栏允许麦克风访问，或直接使用下方快捷指令输入。');
          shouldRestartRef.current = false;
          setListening(false);
        } else if (event.error === 'no-speech') {
          // 安静时浏览器会自动超时，保持监听即可
        } else if (event.error === 'audio-capture') {
          setErrorMessage('未检测到可用的电脑麦克风设备，请检查输入设备连接。');
          shouldRestartRef.current = false;
          setListening(false);
        } else {
          setErrorMessage(`语音识别中断（${event.error}），可点击重试。`);
        }
      };

      rec.onend = () => {
        if (shouldRestartRef.current) {
          try {
            rec.start();
          } catch {
            setListening(false);
            shouldRestartRef.current = false;
          }
        } else {
          setListening(false);
        }
      };

      recognitionRef.current = rec;
    }

    try {
      recognitionRef.current.start();
    } catch {
      // 如果已在运行则忽略
    }
  }, []);

  const toggle = useCallback(() => {
    if (listening) {
      stop();
    } else {
      start();
    }
  }, [listening, start, stop]);

  useEffect(() => {
    return () => {
      shouldRestartRef.current = false;
      try {
        recognitionRef.current?.stop();
      } catch {
        // 清理忽略
      }
    };
  }, []);

  return {
    supported,
    listening,
    interimText,
    errorMessage,
    start,
    stop,
    toggle,
  };
}
