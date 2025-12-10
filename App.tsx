import React, { useEffect, useRef, useState, useCallback } from 'react';
import Webcam from 'react-webcam';
import { FilesetResolver, HandLandmarker } from '@mediapipe/tasks-vision';
import Scene from './components/Scene';
import { FALLBACK_PHRASES } from './constants';
import { fetchCreativePhrases } from './services/geminiService';
import { Maximize, Minimize, Camera, VideoOff, RefreshCcw } from 'lucide-react';

export default function App() {
  // UI State
  const [loading, setLoading] = useState(true);
  const [cameraAllowed, setCameraAllowed] = useState(false);
  const [fullScreen, setFullScreen] = useState(false);
  const [showCamera, setShowCamera] = useState(false); // Toggle small camera preview
  
  // Interaction State
  const [expansionFactor, setExpansionFactor] = useState(0); // 0 = closed, 1 = open
  const [currentPhrase, setCurrentPhrase] = useState("Open your hand to explore...");
  const [phrases, setPhrases] = useState<string[]>(FALLBACK_PHRASES);
  
  // Refs
  const webcamRef = useRef<Webcam>(null);
  const requestRef = useRef<number>(0);
  const handLandmarkerRef = useRef<HandLandmarker | null>(null);
  const previousFactorRef = useRef(0);
  const lastPhraseIndexRef = useRef(0);
  const isGeneratingPhrases = useRef(false);

  // Initialize MediaPipe HandLandmarker
  useEffect(() => {
    const initHandLandmarker = async () => {
      try {
        const vision = await FilesetResolver.forVisionTasks(
          "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.0/wasm"
        );
        handLandmarkerRef.current = await HandLandmarker.createFromOptions(vision, {
          baseOptions: {
            modelAssetPath: `https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task`,
            delegate: "GPU"
          },
          runningMode: "VIDEO",
          numHands: 1
        });
        setLoading(false);
      } catch (error) {
        console.error("Error loading hand landmarker:", error);
        setLoading(false);
      }
    };
    initHandLandmarker();

    // Fetch initial fresh phrases from Gemini
    (async () => {
        const newPhrases = await fetchCreativePhrases(20);
        if (newPhrases.length > 0) {
            setPhrases(prev => [...newPhrases, ...prev]);
        }
    })();
  }, []);

  // Gesture Recognition Loop
  const detectGesture = useCallback(() => {
    if (
      webcamRef.current && 
      webcamRef.current.video && 
      webcamRef.current.video.readyState === 4 &&
      handLandmarkerRef.current
    ) {
      const video = webcamRef.current.video;
      const startTimeMs = performance.now();
      const result = handLandmarkerRef.current.detectForVideo(video, startTimeMs);

      if (result.landmarks && result.landmarks.length > 0) {
        const landmarks = result.landmarks[0];
        
        // Calculate "Openness"
        // Method: Average distance of finger tips (4, 8, 12, 16, 20) from wrist (0)
        // Normalized against a reference distance (e.g., wrist to index base) to handle depth changes
        
        const wrist = landmarks[0];
        const tips = [4, 8, 12, 16, 20]; // Thumb, Index, Middle, Ring, Pinky tips
        
        // Calculate average distance from wrist to all tips
        let totalDist = 0;
        tips.forEach(tipIdx => {
          const tip = landmarks[tipIdx];
          const d = Math.sqrt(
            Math.pow(tip.x - wrist.x, 2) + 
            Math.pow(tip.y - wrist.y, 2)
          ); // Using 2D distance for simplicity, usually enough for open/close
          totalDist += d;
        });
        const avgDist = totalDist / 5;

        // Reference distance: Wrist (0) to Index MCP (5) (Base of index finger)
        // This stays relatively constant regardless of open/close, scales with depth
        const indexBase = landmarks[5];
        const refScale = Math.sqrt(
           Math.pow(indexBase.x - wrist.x, 2) + 
           Math.pow(indexBase.y - wrist.y, 2)
        );

        // Ratio: AvgTipDist / RefScale
        // Empirically: Closed fist ratio ~ 0.8 - 1.2. Open hand ratio ~ 2.0 - 3.0+
        const ratio = avgDist / (refScale || 0.001);

        // Map Ratio to 0-1 range
        // Clamping between 1.2 (closed) and 2.2 (open)
        let targetFactor = (ratio - 1.2) / (2.2 - 1.2);
        targetFactor = Math.max(0, Math.min(1, targetFactor));

        // Smooth the transition (Linear Interpolation)
        const alpha = 0.15; // Smoothing speed
        const smoothedFactor = previousFactorRef.current + (targetFactor - previousFactorRef.current) * alpha;
        previousFactorRef.current = smoothedFactor;

        setExpansionFactor(smoothedFactor);

        // Trigger Phrase Change if expanding rapidly past a threshold
        // Logic: If we were below 0.3 and now go above 0.7, change phrase
        if (smoothedFactor > 0.8 && previousFactorRef.current < 0.7) { // Trigger check (requires tracking prev frame better in logic, simplified here)
            // Handled via effect below
        }

      } else {
        // No hand detected - slowly return to Saturn form (0)
        const smoothedFactor = previousFactorRef.current + (0 - previousFactorRef.current) * 0.05;
        previousFactorRef.current = smoothedFactor;
        setExpansionFactor(smoothedFactor);
      }
    }
    requestRef.current = requestAnimationFrame(detectGesture);
  }, []);

  useEffect(() => {
    requestRef.current = requestAnimationFrame(detectGesture);
    return () => cancelAnimationFrame(requestRef.current);
  }, [detectGesture]);

  // Effect to handle Phrase Switching logic cleanly
  useEffect(() => {
    // Determine if we just "opened"
    // We use a threshold. If factor > 0.7, we are "open".
    // We only want to trigger ONCE per open action.
    // We can use a ref to track "wasOpen".
    
    // For simplicity: Update phrase randomly when factor > 0.8
    // But debounce it so it doesn't flicker.
    // Actually, let's just update it every time it crosses 0.8 from below? 
    // Hard to track "from below" in this effect without more refs.
    
    // Simplified: Just use a timer. If open for > 0.5s, show phrase.
    // Let's rely on the smooth factor. 
  }, [expansionFactor]);

  // Better Trigger Logic for Phrases
  const lastTriggerTime = useRef(0);
  useEffect(() => {
      const now = Date.now();
      if (expansionFactor > 0.75 && now - lastTriggerTime.current > 2000) {
          // Trigger new phrase
          lastTriggerTime.current = now;
          let nextIndex = lastPhraseIndexRef.current + 1;
          if (nextIndex >= phrases.length) nextIndex = 0;
          lastPhraseIndexRef.current = nextIndex;
          setCurrentPhrase(phrases[nextIndex]);
          
          // Background fetch more if running low
          if (phrases.length - nextIndex < 5 && !isGeneratingPhrases.current) {
              isGeneratingPhrases.current = true;
              fetchCreativePhrases(10).then(newP => {
                  if (newP.length) setPhrases(prev => [...prev, ...newP]);
                  isGeneratingPhrases.current = false;
              });
          }
      } else if (expansionFactor < 0.3) {
          // Optional: Reset phrase or fade it out? 
          // For now keep it, it's nice to read while closing.
      }
  }, [expansionFactor, phrases]);


  const toggleFullScreen = () => {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen();
      setFullScreen(true);
    } else {
      if (document.exitFullscreen) {
        document.exitFullscreen();
        setFullScreen(false);
      }
    }
  };

  const regeneratePhrases = async () => {
    setLoading(true);
    const newPhrases = await fetchCreativePhrases(20);
    if (newPhrases.length > 0) {
        setPhrases(newPhrases);
        setCurrentPhrase(newPhrases[0]);
        lastPhraseIndexRef.current = 0;
    }
    setLoading(false);
  }

  return (
    <div className="relative w-full h-screen bg-black text-white overflow-hidden font-sans">
      {/* 3D Scene Layer */}
      <Scene expansionFactor={expansionFactor} />

      {/* Camera Input (Hidden or Small Preview) */}
      <div className={`absolute top-4 right-4 z-20 transition-all duration-300 ${showCamera ? 'opacity-100 scale-100' : 'opacity-0 scale-0 pointer-events-none'}`}>
         <div className="rounded-xl overflow-hidden border-2 border-white/20 shadow-2xl w-48 h-36 bg-black">
            <Webcam
                ref={webcamRef}
                className="w-full h-full object-cover transform -scale-x-100" // Mirror effect
                onUserMedia={() => setCameraAllowed(true)}
                onUserMediaError={() => setCameraAllowed(false)}
                width={320}
                height={240}
                videoConstraints={{ facingMode: "user", width: 320, height: 240 }}
            />
         </div>
      </div>

      {/* Force mount webcam to ensure logic runs even if hidden visually */}
      {!showCamera && (
           <Webcam
           ref={webcamRef}
           className="absolute opacity-0 pointer-events-none"
           onUserMedia={() => setCameraAllowed(true)}
           width={320}
           height={240}
       />
      )}

      {/* UI Overlay */}
      <div className="absolute inset-0 pointer-events-none z-10 flex flex-col justify-between p-8 md:p-12">
        
        {/* Header */}
        <header className="flex justify-between items-start pointer-events-auto">
            <div>
                <h1 className="text-3xl font-light tracking-widest uppercase bg-clip-text text-transparent bg-gradient-to-r from-yellow-200 to-amber-600">
                    NebulaTouch
                </h1>
                <p className="text-xs text-white/50 mt-1 tracking-wider">
                    {loading ? "INITIALIZING VISION MODEL..." : "GESTURE CONTROL ACTIVE"}
                </p>
            </div>
            
            <div className="flex gap-4">
                 <button 
                    onClick={regeneratePhrases}
                    className="p-3 rounded-full bg-white/5 hover:bg-white/10 backdrop-blur-sm border border-white/10 transition-all text-white/70 hover:text-white"
                    title="Generate New AI Wisdom"
                >
                    <RefreshCcw size={20} />
                </button>
                <button 
                    onClick={() => setShowCamera(!showCamera)}
                    className="p-3 rounded-full bg-white/5 hover:bg-white/10 backdrop-blur-sm border border-white/10 transition-all text-white/70 hover:text-white"
                >
                    {showCamera ? <VideoOff size={20} /> : <Camera size={20} />}
                </button>
                <button 
                    onClick={toggleFullScreen}
                    className="p-3 rounded-full bg-white/5 hover:bg-white/10 backdrop-blur-sm border border-white/10 transition-all text-white/70 hover:text-white"
                >
                    {fullScreen ? <Minimize size={20} /> : <Maximize size={20} />}
                </button>
            </div>
        </header>

        {/* Central Phrase Display */}
        <main className="flex-grow flex items-center justify-center text-center">
            <div className={`transition-all duration-1000 ease-out transform ${expansionFactor > 0.5 ? 'opacity-100 translate-y-0 scale-100' : 'opacity-40 translate-y-10 scale-95 blur-sm'}`}>
                <h2 className="text-4xl md:text-6xl font-thin leading-tight max-w-4xl drop-shadow-2xl text-white">
                    "{currentPhrase}"
                </h2>
                {expansionFactor < 0.2 && (
                    <p className="mt-8 text-sm uppercase tracking-[0.3em] text-white/30 animate-pulse">
                        Open your hand to expand
                    </p>
                )}
            </div>
        </main>

        {/* Footer */}
        <footer className="text-center md:text-left pointer-events-auto">
            <div className="flex items-end justify-between">
                 <div className="hidden md:block w-64">
                    {/* Visualizer Bar for Hand Openness */}
                    <div className="flex justify-between text-[10px] uppercase text-white/40 mb-1">
                        <span>Closed</span>
                        <span>Open</span>
                    </div>
                    <div className="h-1 w-full bg-white/10 rounded-full overflow-hidden">
                        <div 
                            className="h-full bg-gradient-to-r from-blue-500 to-purple-500 transition-all duration-100 ease-out"
                            style={{ width: `${expansionFactor * 100}%` }}
                        />
                    </div>
                 </div>

                 {!cameraAllowed && !loading && (
                     <div className="text-red-400 text-sm bg-red-900/20 px-4 py-2 rounded border border-red-500/20">
                         Camera access required for interaction.
                     </div>
                 )}
            </div>
        </footer>

      </div>
    </div>
  );
}
