import React, { useEffect, useRef, useState } from 'react';
import * as faceapi from 'face-api.js';
import { Camera, ShieldCheck, UserCheck, AlertCircle, Loader2 } from 'lucide-react';
import { db, auth } from '../firebase';
import { collection, addDoc, getDocs, query, where } from 'firebase/firestore';
import { checkSpoofing } from '../services/aiService';

interface FaceRecognitionProps {
  onAttendanceMarked: (name: string) => void;
}

export const FaceRecognition: React.FC<FaceRecognitionProps> = ({ onAttendanceMarked }) => {
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [modelsLoaded, setModelsLoaded] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [status, setStatus] = useState<'idle' | 'detecting' | 'recognizing' | 'spoof-check' | 'success' | 'error'>('idle');
  const [message, setMessage] = useState('Initializing camera...');
  const [labeledDescriptors, setLabeledDescriptors] = useState<faceapi.LabeledFaceDescriptors[]>([]);

  useEffect(() => {
    const loadModels = async () => {
      const MODEL_URL = 'https://justadudewhohacks.github.io/face-api.js/models';
      try {
        await Promise.all([
          faceapi.nets.tinyFaceDetector.loadFromUri(MODEL_URL),
          faceapi.nets.faceLandmark68Net.loadFromUri(MODEL_URL),
          faceapi.nets.faceRecognitionNet.loadFromUri(MODEL_URL),
        ]);
        setModelsLoaded(true);
        startVideo();
        loadUserDescriptors();
      } catch (err) {
        console.error('Error loading models:', err);
        setMessage('Failed to load face recognition models.');
      }
    };

    loadModels();
  }, []);

  const loadUserDescriptors = async () => {
    try {
      const usersSnap = await getDocs(collection(db, 'users'));
      const descriptors: faceapi.LabeledFaceDescriptors[] = [];
      
      usersSnap.forEach(doc => {
        const data = doc.data();
        if (data.faceDescriptor) {
          descriptors.push(new faceapi.LabeledFaceDescriptors(
            data.name,
            [new Float32Array(data.faceDescriptor)]
          ));
        }
      });
      
      setLabeledDescriptors(descriptors);
    } catch (err) {
      console.error('Error loading user descriptors:', err);
    }
  };

  const startVideo = () => {
    navigator.mediaDevices.getUserMedia({ video: {} })
      .then(stream => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
        }
      })
      .catch(err => {
        console.error('Error accessing camera:', err);
        setMessage('Camera access denied.');
      });
  };

  const handleCapture = async () => {
    if (!videoRef.current || !canvasRef.current || isProcessing || labeledDescriptors.length === 0) return;

    setIsProcessing(true);
    setStatus('detecting');
    setMessage('Detecting face...');

    try {
      const detections = await faceapi.detectSingleFace(
        videoRef.current,
        new faceapi.TinyFaceDetectorOptions()
      ).withFaceLandmarks().withFaceDescriptor();

      if (!detections) {
        setStatus('error');
        setMessage('No face detected. Please look at the camera.');
        setIsProcessing(false);
        return;
      }

      setStatus('recognizing');
      setMessage('Recognizing user...');

      const faceMatcher = new faceapi.FaceMatcher(labeledDescriptors, 0.6);
      const bestMatch = faceMatcher.findBestMatch(detections.descriptor);

      if (bestMatch.label === 'unknown') {
        setStatus('error');
        setMessage('User not recognized.');
        setIsProcessing(false);
        return;
      }

      setStatus('spoof-check');
      setMessage('Anti-spoofing check...');

      // Capture frame for spoof check
      const canvas = document.createElement('canvas');
      canvas.width = videoRef.current.videoWidth;
      canvas.height = videoRef.current.videoHeight;
      canvas.getContext('2d')?.drawImage(videoRef.current, 0, 0);
      const base64Image = canvas.toDataURL('image/jpeg');

      const isReal = await checkSpoofing(base64Image);

      if (!isReal) {
        setStatus('error');
        setMessage('Spoofing attempt detected!');
        setIsProcessing(false);
        return;
      }

      // Mark Attendance
      setStatus('success');
      setMessage(`Welcome, ${bestMatch.label}!`);
      
      const userQuery = query(collection(db, 'users'), where('name', '==', bestMatch.label));
      const userSnap = await getDocs(userQuery);
      const userData = userSnap.docs[0]?.data();

      await addDoc(collection(db, 'attendance'), {
        userId: userSnap.docs[0]?.id || 'unknown',
        userName: bestMatch.label,
        timestamp: new Date().toISOString(),
        status: 'present',
        spoofCheck: true
      });

      onAttendanceMarked(bestMatch.label);
      
      setTimeout(() => {
        setStatus('idle');
        setMessage('Ready for next scan');
        setIsProcessing(false);
      }, 3000);

    } catch (err) {
      console.error('Recognition error:', err);
      setStatus('error');
      setMessage('An error occurred during recognition.');
      setIsProcessing(false);
    }
  };

  return (
    <div className="flex flex-col items-center space-y-6">
      <div className="relative w-full max-w-md aspect-video bg-black rounded-2xl overflow-hidden shadow-2xl border-4 border-white/10">
        <video
          ref={videoRef}
          autoPlay
          muted
          className="w-full h-full object-cover"
          onPlay={() => {
            setStatus('idle');
            setMessage('Ready to scan');
          }}
        />
        <canvas ref={canvasRef} className="absolute inset-0 pointer-events-none" />
        
        {isProcessing && (
          <div className="absolute inset-0 bg-black/40 backdrop-blur-sm flex flex-center items-center justify-center">
            <div className="flex flex-col items-center space-y-3">
              <Loader2 className="w-12 h-12 text-emerald-400 animate-spin" />
              <p className="text-white font-medium">{message}</p>
            </div>
          </div>
        )}

        <div className="absolute bottom-4 left-4 right-4">
          <div className={`px-4 py-2 rounded-lg text-sm font-medium flex items-center space-x-2 ${
            status === 'success' ? 'bg-emerald-500/90 text-white' :
            status === 'error' ? 'bg-rose-500/90 text-white' :
            'bg-black/60 text-white backdrop-blur-md'
          }`}>
            {status === 'success' && <ShieldCheck className="w-4 h-4" />}
            {status === 'error' && <AlertCircle className="w-4 h-4" />}
            {status === 'idle' && <Camera className="w-4 h-4" />}
            <span>{message}</span>
          </div>
        </div>
      </div>

      <button
        onClick={handleCapture}
        disabled={isProcessing || !modelsLoaded}
        className="group relative px-8 py-4 bg-emerald-600 hover:bg-emerald-500 disabled:bg-zinc-800 text-white rounded-full font-bold transition-all transform hover:scale-105 active:scale-95 shadow-lg shadow-emerald-900/20 flex items-center space-x-3"
      >
        <UserCheck className="w-6 h-6" />
        <span>Mark Attendance</span>
      </button>
    </div>
  );
};
