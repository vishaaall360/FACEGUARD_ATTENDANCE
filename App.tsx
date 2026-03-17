import React, { useState, useEffect } from 'react';
import { FaceRecognition } from './components/FaceRecognition';
import { AttendanceDashboard } from './components/AttendanceDashboard';
import { auth, db } from './firebase';
import { signInWithPopup, GoogleAuthProvider, onAuthStateChanged, signOut } from 'firebase/auth';
import { doc, getDoc, setDoc } from 'firebase/firestore';
import { LogIn, LogOut, Shield, LayoutDashboard, Camera, UserPlus } from 'lucide-react';
import * as faceapi from 'face-api.js';

export default function App() {
  const [user, setUser] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [view, setView] = useState<'scan' | 'dashboard' | 'register'>('scan');
  const [isRegistering, setIsRegistering] = useState(false);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (u) => {
      if (u) {
        const userDoc = await getDoc(doc(db, 'users', u.uid));
        setUser({ ...u, role: userDoc.data()?.role || 'employee' });
      } else {
        setUser(null);
      }
      setLoading(false);
    });
    return () => unsubscribe();
  }, []);

  const handleLogin = async () => {
    try {
      const provider = new GoogleAuthProvider();
      await signInWithPopup(auth, provider);
    } catch (err) {
      console.error('Login error:', err);
    }
  };

  const handleRegisterFace = async () => {
    if (!auth.currentUser) return;
    setIsRegistering(true);
    
    try {
      const video = document.querySelector('video');
      if (!video) throw new Error('Video not found');

      const detections = await faceapi.detectSingleFace(
        video,
        new faceapi.TinyFaceDetectorOptions()
      ).withFaceLandmarks().withFaceDescriptor();

      if (!detections) {
        alert('No face detected. Please look at the camera.');
        return;
      }

      await setDoc(doc(db, 'users', auth.currentUser.uid), {
        uid: auth.currentUser.uid,
        name: auth.currentUser.displayName || 'Anonymous',
        email: auth.currentUser.email,
        faceDescriptor: Array.from(detections.descriptor),
        role: 'employee',
        createdAt: new Date().toISOString()
      });

      alert('Face registered successfully!');
      setView('scan');
    } catch (err) {
      console.error('Registration error:', err);
      alert('Failed to register face.');
    } finally {
      setIsRegistering(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-black flex items-center justify-center">
        <div className="animate-pulse text-emerald-500 font-mono">LOADING SYSTEM...</div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#050505] text-zinc-100 font-sans selection:bg-emerald-500/30">
      {/* Navigation */}
      <nav className="border-b border-white/5 bg-black/50 backdrop-blur-xl sticky top-0 z-50">
        <div className="max-w-7xl mx-auto px-6 h-20 flex items-center justify-between">
          <div className="flex items-center space-x-3">
            <div className="w-10 h-10 bg-emerald-600 rounded-xl flex items-center justify-center shadow-lg shadow-emerald-900/20">
              <Shield className="w-6 h-6 text-white" />
            </div>
            <div>
              <h1 className="text-xl font-bold tracking-tight">FaceGuard</h1>
              <p className="text-[10px] text-emerald-500 font-mono uppercase tracking-widest">Secure Attendance</p>
            </div>
          </div>

          <div className="flex items-center space-x-4">
            {user ? (
              <>
                <button 
                  onClick={() => setView('scan')}
                  className={`p-2 rounded-lg transition-colors ${view === 'scan' ? 'bg-white/10 text-emerald-400' : 'text-zinc-400 hover:text-white'}`}
                >
                  <Camera className="w-5 h-5" />
                </button>
                <button 
                  onClick={() => setView('dashboard')}
                  className={`p-2 rounded-lg transition-colors ${view === 'dashboard' ? 'bg-white/10 text-emerald-400' : 'text-zinc-400 hover:text-white'}`}
                >
                  <LayoutDashboard className="w-5 h-5" />
                </button>
                <div className="h-8 w-px bg-white/10 mx-2" />
                <div className="flex items-center space-x-3">
                  <img src={user.photoURL} alt="" className="w-8 h-8 rounded-full border border-white/10" referrerPolicy="no-referrer" />
                  <button onClick={() => signOut(auth)} className="text-zinc-400 hover:text-white transition-colors">
                    <LogOut className="w-5 h-5" />
                  </button>
                </div>
              </>
            ) : (
              <button 
                onClick={handleLogin}
                className="flex items-center space-x-2 px-4 py-2 bg-white text-black rounded-lg font-semibold hover:bg-zinc-200 transition-colors"
              >
                <LogIn className="w-4 h-4" />
                <span>Sign In</span>
              </button>
            )}
          </div>
        </div>
      </nav>

      <main className="max-w-7xl mx-auto px-6 py-12">
        {!user ? (
          <div className="flex flex-col items-center justify-center py-20 text-center">
            <div className="w-24 h-24 bg-zinc-900 rounded-3xl flex items-center justify-center mb-8 border border-white/5">
              <Shield className="w-12 h-12 text-zinc-700" />
            </div>
            <h2 className="text-4xl font-bold mb-4">Secure Access Required</h2>
            <p className="text-zinc-500 max-w-md mb-8">
              Please sign in with your corporate account to access the FaceGuard attendance system.
            </p>
            <button 
              onClick={handleLogin}
              className="px-8 py-4 bg-emerald-600 rounded-full font-bold hover:bg-emerald-500 transition-all transform hover:scale-105"
            >
              Get Started
            </button>
          </div>
        ) : (
          <div className="space-y-12">
            {view === 'scan' && (
              <div className="max-w-2xl mx-auto">
                <div className="text-center mb-12">
                  <h2 className="text-3xl font-bold mb-2">Attendance Terminal</h2>
                  <p className="text-zinc-500">Position your face within the frame to mark attendance</p>
                </div>
                <FaceRecognition onAttendanceMarked={(name) => console.log('Marked:', name)} />
                
                <div className="mt-12 p-6 bg-zinc-900/50 border border-white/5 rounded-2xl flex items-center justify-between">
                  <div>
                    <h4 className="font-semibold">Not registered?</h4>
                    <p className="text-sm text-zinc-500">Register your face to start using the system</p>
                  </div>
                  <button 
                    onClick={handleRegisterFace}
                    disabled={isRegistering}
                    className="flex items-center space-x-2 px-4 py-2 bg-white/5 hover:bg-white/10 border border-white/10 rounded-lg transition-colors"
                  >
                    <UserPlus className="w-4 h-4" />
                    <span>{isRegistering ? 'Registering...' : 'Register Face'}</span>
                  </button>
                </div>
              </div>
            )}

            {view === 'dashboard' && (
              <AttendanceDashboard />
            )}
          </div>
        )}
      </main>

      {/* Footer Decoration */}
      <div className="fixed bottom-0 left-0 right-0 h-1 bg-gradient-to-r from-emerald-500 via-blue-500 to-emerald-500 opacity-20" />
    </div>
  );
}
