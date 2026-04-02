import React, { Component, createContext, useContext, useEffect, useState, ReactNode, useRef } from 'react';
import { 
  BrowserRouter as Router, 
  Routes, 
  Route, 
  Navigate, 
  useNavigate, 
  useParams 
} from 'react-router-dom';
import { 
  auth, 
  db, 
  googleProvider, 
  signInWithPopup, 
  signOut, 
  onAuthStateChanged, 
  User, 
  collection, 
  doc, 
  setDoc, 
  getDoc, 
  getDocs, 
  query, 
  where, 
  onSnapshot, 
  serverTimestamp, 
  deleteDoc,
  Timestamp,
  OperationType,
  handleFirestoreError
} from './firebase';
import { 
  LayoutDashboard, 
  Plus, 
  LogOut, 
  ExternalLink, 
  Copy, 
  Trash2, 
  Settings, 
  Play, 
  Image as ImageIcon, 
  Video, 
  Youtube,
  Check,
  ChevronRight,
  Monitor,
  Code,
  RefreshCw,
  Calendar,
  Clock,
  Radio,
  Upload,
  AlertCircle,
  MessageSquare,
  X,
  Users,
  Shield,
  Lock,
  Unlock,
  UserPlus,
  Search,
  MoreVertical,
  UserCheck,
  UserX,
  History,
  BarChart3,
  Filter,
  ArrowUpRight,
  ArrowDownRight,
  Activity,
  Bell,
  Layout,
  Volume2,
  VolumeX
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';

import { cn } from './lib/utils';
import { saveVideo, getVideo, deleteVideo, getAllVideos, VideoFile } from './lib/videoStorage';

// --- Types ---
interface ScheduledBroadcast {
  id: string;
  videoId: string;
  startTime: string;
  endTime?: string;
  title: string;
  description?: string;
  thumbnailUrl?: string;
  isLocal?: boolean;
  serverUrl?: string;
}

interface Widget {
  id: string;
  name: string;
  channelId: string;
  sourceType: 'live' | 'upload' | 'schedule';
  placeholderType: 'image' | 'video';
  placeholderUrl: string;
  placeholderBase64?: string;
  userId: string;
  createdAt: any;
  themeColor?: string;
  customLiveText?: string;
  showChannelName?: boolean;
  borderRadius?: string;
  fontFamily?: string;
  animationStyle?: 'pulse' | 'glow' | 'none';
  showViewCount?: boolean;
  showChat?: boolean;
  customCss?: string;
  autoRefresh?: boolean;
  refreshInterval?: number;
  language?: 'fr' | 'en';
  scheduledBroadcasts?: ScheduledBroadcast[];
  showViewCount_v2?: boolean; // Internal tracking if needed
  channelAvatar?: string;
  channelTitle?: string;
  loopUploadedVideos?: boolean;
  canonicalChannelId?: string;
  manualLiveVideoId?: string;
  showLiveBadge?: boolean;
  serverVideoUrl?: string;
}

interface UserSettings {
  youtubeApiKey?: string;
}

interface UserProfile {
  uid: string;
  email: string;
  displayName?: string;
  photoURL?: string;
  role: 'admin' | 'user';
  isBlocked: boolean;
  maxWidgets?: number;
  maxUploadGB?: number;
  createdAt: any;
  lastActive: any;
  expiresAt?: any;
}

// --- Auth Context ---
interface AuthContextType {
  user: User | null;
  profile: UserProfile | null;
  loading: boolean;
  isLoggingIn: boolean;
  loginError: string | null;
  isBlocked: boolean;
  isExpired: boolean;
  isAdmin: boolean;
  login: () => Promise<void>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider = ({ children }: { children: ReactNode }) => {
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [isLoggingIn, setIsLoggingIn] = useState(false);
  const [loginError, setLoginError] = useState<string | null>(null);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      setUser(user);
      if (user) {
        // 1. Try to find by UID
        const userDoc = await getDoc(doc(db, 'users', user.uid));
        if (userDoc.exists()) {
          const data = userDoc.data() as UserProfile;
          setProfile(data);
          
          // Update last active and ensure limits exist
          const updates: any = {
            lastActive: new Date().toISOString()
          };
          if (data.maxWidgets === undefined) updates.maxWidgets = 5;
          if (data.maxUploadGB === undefined) updates.maxUploadGB = 2;

          await setDoc(doc(db, 'users', user.uid), updates, { merge: true });
        } else {
          // 2. Try to find by Email (pre-created by admin)
          const q = query(collection(db, 'users'), where('email', '==', user.email));
          const querySnapshot = await getDocs(q);
          
          if (!querySnapshot.empty) {
            const existingDoc = querySnapshot.docs[0];
            const data = existingDoc.data() as UserProfile;
            
            // Link UID to this profile
            const updatedProfile = {
              ...data,
              uid: user.uid,
              displayName: user.displayName || data.displayName,
              photoURL: user.photoURL || data.photoURL,
              lastActive: serverTimestamp()
            };
            
            // If the doc ID was different (e.g. random ID), we might want to move it or just update it.
            // For simplicity, we'll just update the existing doc.
            await setDoc(doc(db, 'users', existingDoc.id), updatedProfile, { merge: true });
            setProfile({
              ...updatedProfile,
              lastActive: new Date().toISOString() // Local state expects string
            } as UserProfile);
          } else {
            // 3. Create new profile
            const newProfile = {
              uid: user.uid,
              email: user.email || '',
              displayName: user.displayName || '',
              photoURL: user.photoURL || '',
              role: user.email === 'dieudonnetoko773@gmail.com' ? 'admin' : 'user',
              isBlocked: false,
              maxWidgets: 5,
              maxUploadGB: 2,
              createdAt: serverTimestamp(),
              lastActive: serverTimestamp()
            };
            await setDoc(doc(db, 'users', user.uid), newProfile);
            setProfile({
              ...newProfile,
              createdAt: new Date().toISOString(),
              lastActive: new Date().toISOString()
            } as UserProfile);
          }
        }
      } else {
        setProfile(null);
      }
      setLoading(false);
    });
    return unsubscribe;
  }, []);

  const login = async () => {
    if (isLoggingIn) return;
    setIsLoggingIn(true);
    setLoginError(null);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (error: any) {
      if (error.code === 'auth/cancelled-popup-request') {
        console.warn("Login popup request was cancelled due to another request.");
      } else if (error.code === 'auth/popup-closed-by-user') {
        setLoginError("La fenêtre de connexion a été fermée.");
      } else {
        console.error("Login failed", error);
        setLoginError("Échec de la connexion. Veuillez réessayer.");
      }
    } finally {
      setIsLoggingIn(false);
    }
  };

  const logout = async () => {
    try {
      await signOut(auth);
    } catch (error) {
      console.error("Logout failed", error);
    }
  };

  const isBlocked = profile?.isBlocked || false;
  const isExpired = profile?.expiresAt ? new Date(profile.expiresAt) < new Date() : false;
  const isAdmin = profile?.role === 'admin' || profile?.email === 'dieudonnetoko773@gmail.com';

  if (isBlocked || isExpired) {
    return (
      <div className="min-h-screen bg-gray-900 flex items-center justify-center p-6 text-center">
        <div className="max-w-md w-full bg-white rounded-[3rem] p-12 shadow-2xl">
          <div className="w-20 h-20 bg-red-100 rounded-full flex items-center justify-center mx-auto mb-6">
            <Lock className="w-10 h-10 text-red-600" />
          </div>
          <h1 className="text-2xl font-black text-gray-900 mb-4 uppercase tracking-tight">Accès Bloqué</h1>
          <p className="text-gray-500 mb-8">
            {isBlocked 
              ? "Votre compte a été suspendu par un administrateur." 
              : "Votre période d'accès a expiré. Veuillez contacter l'administrateur pour renouveler votre accès."}
          </p>
          <button 
            onClick={logout}
            className="w-full py-4 bg-gray-900 text-white rounded-2xl font-bold hover:bg-gray-800 transition-all"
          >
            Se déconnecter
          </button>
        </div>
      </div>
    );
  }

  return (
    <AuthContext.Provider value={{ user, profile, loading, isLoggingIn, loginError, isBlocked, isExpired, isAdmin, login, logout }}>
      {children}
    </AuthContext.Provider>
  );
};

const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) throw new Error("useAuth must be used within AuthProvider");
  return context;
};

// --- Constants & Cache ---
const CACHE_KEY = 'yt_widget_status_cache';
const CACHE_DURATION = 5 * 60 * 1000; // 5 minutes

const extractChannelId = (id: string) => {
  if (!id) return "";
  // Handle full URLs
  const handleMatch = id.match(/(?:youtube\.com\/@|youtube\.com\/user\/|youtube\.com\/channel\/|youtube\.com\/c\/)([^/?#]+)/);
  if (handleMatch) return handleMatch[1];
  // Handle @handle
  return id.replace('@', '').trim();
};

// Helper for FREE YouTube Status (No API Key)
async function checkYouTubeStatusFree(channelId: string, videoId?: string) {
  try {
    const cleanId = extractChannelId(channelId);
    const url = `/api/yt/status/${cleanId}${videoId ? `?videoId=${videoId}` : ''}`;
    
    try {
      const res = await fetch(url);
      if (res.ok) return await res.json();
    } catch (e) {
      console.warn("Backend API unavailable, falling back to basic status check");
    }

    // Fallback: If backend is unavailable, we return a basic "offline" state
    // This prevents the app from breaking when exported to static HTML
    return {
      isLive: false,
      videoId: videoId || null,
      viewCount: null,
      channelTitle: null,
      avatarUrl: null,
      thumbnailUrl: null,
      canonicalChannelId: channelId,
      error: "Le backend n'est pas disponible. Si vous avez exporté le projet, assurez-vous de lancer le serveur avec 'npm start' pour activer les fonctionnalités dynamiques."
    };
  } catch (err) {
    console.error("Free YouTube check failed:", err);
    throw err;
  }
}

interface CachedStatus {
  isLive: boolean;
  videoId: string | null;
  viewCount?: string;
  timestamp: number;
}

const getPersistentCache = (): Map<string, CachedStatus> => {
  try {
    const saved = localStorage.getItem(CACHE_KEY);
    if (saved) {
      const parsed = JSON.parse(saved);
      // Filter out expired entries
      const now = Date.now();
      const validEntries = Object.entries(parsed).filter(([_, value]: [any, any]) => now - value.timestamp < CACHE_DURATION);
      return new Map(validEntries as any);
    }
  } catch (e) {
    console.error("Failed to load cache", e);
  }
  return new Map();
};

const statusCache = getPersistentCache();

const saveCache = () => {
  try {
    const obj = Object.fromEntries(statusCache.entries());
    localStorage.setItem(CACHE_KEY, JSON.stringify(obj));
  } catch (e) {
    console.error("Failed to save cache", e);
  }
};

const extractVideoId = (id: string | null) => {
  if (!id) return null;
  const match = id.match(/(?:youtu\.be\/|youtube\.com\/(?:embed\/|v\/|watch\?v=|watch\?.+&v=))([^&?]{11})/);
  if (match) return match[1];
  const idMatch = id.match(/[a-zA-Z0-9_-]{11}/);
  return idMatch ? idMatch[0] : id;
};

// --- Components ---

const ErrorBoundary = ({ children }: { children: ReactNode }) => {
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const handleError = (e: ErrorEvent) => {
      console.error("Caught error:", e);
      try {
        const parsed = JSON.parse(e.message);
        if (parsed.error) setError(parsed.error);
        else setError("Une erreur inattendue est survenue.");
      } catch {
        setError(e.message || "Une erreur inattendue est survenue.");
      }
    };
    window.addEventListener('error', handleError);
    return () => window.removeEventListener('error', handleError);
  }, []);

  if (error) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#0a0a0a] p-4 font-sans">
        <div className="bg-white p-10 rounded-[2.5rem] shadow-2xl max-w-md w-full text-center">
          <div className="w-16 h-16 bg-red-50 rounded-2xl flex items-center justify-center mx-auto mb-6">
            <Settings className="text-red-600 w-8 h-8 animate-spin" />
          </div>
          <h2 className="text-2xl font-black text-gray-900 mb-4 tracking-tight">Oups !</h2>
          <p className="text-gray-500 mb-8 leading-relaxed">{error}</p>
          <button 
            onClick={() => { setError(null); window.location.href = '/'; }}
            className="w-full py-4 bg-gray-900 text-white rounded-2xl font-bold hover:bg-black transition-all shadow-xl"
          >
            Retour à l'accueil
          </button>
        </div>
      </div>
    );
  }

  return <>{children}</>;
};

const Navbar = () => {
  const { user, profile, logout, isAdmin } = useAuth();
  const navigate = useNavigate();

  return (
    <nav className="border-b border-gray-100 bg-white/70 backdrop-blur-xl sticky top-0 z-50">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex justify-between h-20 items-center">
          <div className="flex items-center gap-3 cursor-pointer group" onClick={() => navigate('/')}>
            <div className="w-12 h-12 bg-red-600 rounded-[1rem] flex items-center justify-center shadow-xl shadow-red-200 group-hover:rotate-6 transition-transform">
              <Youtube className="text-white w-7 h-7" />
            </div>
            <div className="flex flex-col">
              <span className="text-xl font-black tracking-tight text-gray-900 leading-none">LIVE STREAM <span className="text-red-600">GO</span></span>
              <span className="text-[10px] font-bold text-gray-400 uppercase tracking-[0.2em] mt-1">CREATEUR DE LIVE</span>
            </div>
          </div>
          
          {user && (
            <div className="flex items-center gap-4 md:gap-6">
              {isAdmin && (
                <button 
                  onClick={() => navigate('/admin')}
                  className="hidden md:flex items-center gap-2 px-4 py-2 bg-gray-900 text-white rounded-xl font-bold text-xs hover:bg-black transition-all shadow-lg"
                >
                  <Shield className="w-4 h-4" />
                  Admin
                </button>
              )}
              <button 
                onClick={() => navigate('/settings')}
                className="p-3 text-gray-400 hover:text-gray-900 hover:bg-gray-50 rounded-xl transition-all"
                title="Paramètres"
              >
                <Settings className="w-5 h-5" />
              </button>
              <div className="hidden md:flex flex-col items-end">
                <span className="text-sm font-black text-gray-900">{user.displayName}</span>
                <span className="text-[10px] font-bold text-gray-400 uppercase tracking-wider">
                  {isAdmin ? 'Administrateur' : 'Compte Pro'}
                </span>
              </div>
              <div className="relative group">
                <img src={user.photoURL || undefined} alt="" className="w-10 h-10 rounded-2xl border-2 border-white shadow-lg cursor-pointer" referrerPolicy="no-referrer" />
                <div className="absolute top-full right-0 mt-2 w-48 bg-white rounded-2xl shadow-2xl border border-gray-100 p-2 opacity-0 invisible group-hover:opacity-100 group-hover:visible transition-all">
                  {isAdmin && (
                    <button 
                      onClick={() => navigate('/admin')}
                      className="w-full md:hidden flex items-center gap-3 px-4 py-3 text-sm font-bold text-gray-900 hover:bg-gray-50 rounded-xl transition-colors"
                    >
                      <Shield className="w-4 h-4" />
                      Admin
                    </button>
                  )}
                  <button 
                    onClick={logout}
                    className="w-full flex items-center gap-3 px-4 py-3 text-sm font-bold text-red-600 hover:bg-red-50 rounded-xl transition-colors"
                  >
                    <LogOut className="w-4 h-4" />
                    Déconnexion
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </nav>
  );
};

const SettingsPage = () => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [apiKey, setApiKey] = useState('');
  const [saving, setSaving] = useState(false);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState<{type: 'success' | 'error', text: string} | null>(null);

  useEffect(() => {
    if (!user) return;
    const fetchSettings = async () => {
      try {
        const docRef = doc(db, 'users', user.uid, 'settings', 'main');
        const docSnap = await getDoc(docRef);
        if (docSnap.exists()) {
          setApiKey(docSnap.data().youtubeApiKey || '');
        }
      } catch (error) {
        console.error("Failed to fetch settings", error);
      } finally {
        setLoading(false);
      }
    };
    fetchSettings();
  }, [user]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setSaving(true);
    setMessage(null);
    try {
      await setDoc(doc(db, 'users', user.uid, 'settings', 'main'), {
        youtubeApiKey: apiKey,
        userId: user.uid,
        updatedAt: serverTimestamp()
      }, { merge: true });
      setMessage({ type: 'success', text: 'Paramètres enregistrés avec succès !' });
    } catch (error) {
      setMessage({ type: 'error', text: 'Erreur lors de l\'enregistrement.' });
      handleFirestoreError(error, OperationType.UPDATE, `users/${user.uid}/settings/main`);
    } finally {
      setSaving(false);
    }
  };

  if (loading) return (
    <div className="flex flex-col items-center justify-center min-h-screen gap-4">
      <div className="w-12 h-12 border-4 border-red-600/20 border-t-red-600 rounded-full animate-spin" />
      <span className="text-gray-400 font-bold uppercase tracking-widest text-xs">Chargement...</span>
    </div>
  );

  return (
    <div className="max-w-4xl mx-auto px-4 py-16">
      <button 
        onClick={() => navigate('/')}
        className="text-gray-400 hover:text-gray-900 font-black uppercase tracking-widest text-xs flex items-center gap-3 mb-12 transition-all"
      >
        <div className="w-8 h-8 bg-white border border-gray-100 rounded-lg flex items-center justify-center shadow-sm">
          <ChevronRight className="w-4 h-4 rotate-180" />
        </div>
        Tableau de bord
      </button>

      <div className="bg-white rounded-[3rem] p-10 md:p-14 border border-gray-100 shadow-2xl shadow-gray-200/50">
        <div className="flex items-center gap-6 mb-10">
          <div className="w-16 h-16 bg-gray-900 text-white rounded-2xl flex items-center justify-center shadow-xl">
            <Settings className="w-8 h-8" />
          </div>
          <div>
            <h1 className="text-4xl font-black text-gray-900 tracking-tight">Paramètres</h1>
            <p className="text-gray-500">Configurez vos préférences globales</p>
          </div>
        </div>

        <form onSubmit={handleSave} className="space-y-10">
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <label className="text-xs font-black text-gray-900 uppercase tracking-widest">Clé API YouTube Data (v3) - <span className="text-gray-400">Optionnel</span></label>
              <a 
                href="https://console.cloud.google.com/apis/library/youtube.googleapis.com" 
                target="_blank" 
                rel="noopener noreferrer"
                className="text-[10px] font-bold text-red-600 hover:underline flex items-center gap-1"
              >
                Obtenir une clé <ExternalLink className="w-3 h-3" />
              </a>
            </div>
            <div className="relative">
              <input 
                type="password"
                value={apiKey}
                onChange={e => setApiKey(e.target.value)}
                placeholder="Entrez votre clé API YouTube (Optionnel)"
                className="w-full px-6 py-5 bg-gray-50 border-2 border-transparent focus:border-red-600 focus:bg-white rounded-2xl outline-none transition-all font-mono text-sm"
              />
              <div className="absolute right-6 top-1/2 -translate-y-1/2 text-gray-300">
                <Youtube className="w-5 h-5" />
              </div>
            </div>
            <p className="text-[10px] text-gray-400 font-medium leading-relaxed">
              Par défaut, une solution gratuite de vérification est utilisée. Ajouter votre propre clé API peut améliorer la fiabilité et la rapidité des mises à jour si vous avez beaucoup de widgets.
            </p>
          </div>

          {message && (
            <motion.div 
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              className={cn(
                "p-4 rounded-2xl flex items-center gap-3 text-sm font-bold",
                message.type === 'success' ? "bg-green-50 text-green-700 border border-green-100" : "bg-red-50 text-red-700 border border-red-100"
              )}
            >
              {message.type === 'success' ? <Check className="w-5 h-5" /> : <AlertCircle className="w-5 h-5" />}
              {message.text}
            </motion.div>
          )}

          <div className="pt-6">
            <button 
              type="submit"
              disabled={saving}
              className="w-full py-5 bg-gray-900 text-white rounded-2xl font-black uppercase tracking-[0.2em] text-xs hover:bg-black transition-all shadow-xl disabled:opacity-50 flex items-center justify-center gap-3"
            >
              {saving ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />}
              Enregistrer les modifications
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
const LoginPage = () => {
  const { login, user, loading, isLoggingIn, loginError } = useAuth();
  const navigate = useNavigate();

  useEffect(() => {
    if (user) navigate('/');
  }, [user, navigate]);

  if (loading) return null;

  return (
    <div className="min-h-screen bg-[#fafafa] flex flex-col items-center justify-center p-4">
      <motion.div 
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        className="max-w-md w-full bg-white p-10 rounded-[2.5rem] shadow-2xl shadow-gray-200/50 border border-gray-100 text-center"
      >
        <div className="w-20 h-20 bg-red-600 rounded-3xl flex items-center justify-center shadow-2xl shadow-red-200 mx-auto mb-8">
          <Radio className="text-white w-10 h-10" />
        </div>
        <h1 className="text-4xl font-black mb-4 tracking-tighter uppercase bg-clip-text text-transparent bg-gradient-to-br from-gray-900 via-red-600 to-red-900 leading-tight">
          BIENVENUE SUR LIVE STREAM GO
        </h1>
        <p className="text-gray-500 mb-10 text-lg leading-relaxed font-medium">
          Créez et gérez vos widgets Live TV professionnels en quelques clics.
        </p>

        {loginError && (
          <div className="mb-6 p-4 bg-red-50 border border-red-100 text-red-600 rounded-xl text-sm font-medium flex items-center gap-2">
            <AlertCircle className="w-4 h-4 flex-shrink-0" />
            <span className="text-left">{loginError}</span>
          </div>
        )}

        <button 
          onClick={login}
          disabled={isLoggingIn}
          className={`w-full py-4 rounded-2xl font-bold text-lg transition-all flex items-center justify-center gap-3 shadow-xl ${
            isLoggingIn 
              ? 'bg-gray-400 cursor-not-allowed text-white' 
              : 'bg-gray-900 text-white hover:bg-black hover:shadow-gray-300'
          }`}
        >
          {isLoggingIn ? (
            <>
              <RefreshCw className="w-6 h-6 animate-spin" />
              Connexion en cours...
            </>
          ) : (
            <>
              <img src="https://www.gstatic.com/firebasejs/ui/2.0.0/images/auth/google.svg" className="w-6 h-6" alt="" />
              Continuer avec Google
            </>
          )}
        </button>
      </motion.div>
    </div>
  );
};

const ShareModal = ({ widget, onClose }: { widget: Widget, onClose: () => void }) => {
  const [copied, setCopied] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<'iframe' | 'script' | 'link' | 'floating'>('iframe');

  const embedCodes = {
    iframe: `<iframe src="${window.location.origin}/widget/${widget.id}" width="100%" height="800" frameborder="0" allowfullscreen></iframe>`,
    script: `<div id="live-stream-go-${widget.id}"></div>\n<script src="${window.location.origin}/embed.js" data-widget-id="${widget.id}"></script>`,
    link: `${window.location.origin}/widget/${widget.id}`,
    floating: `<script src="${window.location.origin}/embed.js" data-widget-id="${widget.id}" data-mode="floating" data-position="bottom-right"></script>`
  };

  const copyToClipboard = (text: string, type: string) => {
    navigator.clipboard.writeText(text);
    setCopied(type);
    setTimeout(() => setCopied(null), 2000);
  };

  return (
    <div className="fixed inset-0 z-[120] flex items-center justify-center p-4">
      <motion.div 
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        onClick={onClose}
        className="absolute inset-0 bg-black/60 backdrop-blur-sm"
      />
      <motion.div 
        initial={{ opacity: 0, scale: 0.95, y: 10 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.95, y: 10 }}
        className="relative w-full max-w-2xl bg-white rounded-[3rem] p-10 shadow-2xl overflow-hidden"
      >
        <div className="flex items-center justify-between mb-8">
          <div className="flex items-center gap-4">
            <div className="w-12 h-12 bg-blue-50 text-blue-600 rounded-2xl flex items-center justify-center">
              <ExternalLink className="w-6 h-6" />
            </div>
            <div>
              <h3 className="text-2xl font-black text-gray-900 tracking-tight">Intégration Externe</h3>
              <p className="text-gray-500 text-sm">Choisissez comment intégrer votre widget</p>
            </div>
          </div>
          <button onClick={onClose} className="p-2 hover:bg-gray-100 rounded-xl transition-colors">
            <X className="w-6 h-6 text-gray-400" />
          </button>
        </div>

        <div className="flex bg-gray-50 p-1.5 rounded-2xl mb-8 overflow-x-auto no-scrollbar">
          {(['iframe', 'script', 'link', 'floating'] as const).map((tab) => (
            <button 
              key={tab}
              onClick={() => setActiveTab(tab)}
              className={cn(
                "flex-1 py-3 px-4 rounded-xl font-black text-[10px] uppercase tracking-widest transition-all whitespace-nowrap",
                activeTab === tab ? "bg-white shadow-md text-gray-900" : "text-gray-400"
              )}
            >
              {tab === 'iframe' ? 'Iframe' : tab === 'script' ? 'Script' : tab === 'link' ? 'Lien' : 'Flottant'}
            </button>
          ))}
        </div>

        <div className="space-y-6">
          <div className="bg-gray-900 p-6 rounded-2xl font-mono text-xs text-blue-400 break-all relative group min-h-[120px] flex items-center">
            <code>{embedCodes[activeTab]}</code>
            <button 
              onClick={() => copyToClipboard(embedCodes[activeTab], activeTab)}
              className="absolute top-4 right-4 p-3 bg-white/10 hover:bg-white/20 text-white rounded-xl backdrop-blur-md transition-all"
            >
              {copied === activeTab ? <Check className="w-4 h-4 text-green-400" /> : <Copy className="w-4 h-4" />}
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="p-6 bg-gray-50 rounded-2xl border border-gray-100">
              <h4 className="text-xs font-black text-gray-900 uppercase tracking-widest mb-2">WordPress</h4>
              <p className="text-[10px] text-gray-500 leading-relaxed">Utilisez le bloc "HTML Personnalisé" et collez le code Iframe.</p>
            </div>
            <div className="p-6 bg-gray-50 rounded-2xl border border-gray-100">
              <h4 className="text-xs font-black text-gray-900 uppercase tracking-widest mb-2">Wix / Shopify</h4>
              <p className="text-[10px] text-gray-500 leading-relaxed">Ajoutez un élément "Embed Code" ou "Custom Liquid" pour l'intégration.</p>
            </div>
          </div>
        </div>

        <div className="mt-10 pt-8 border-t border-gray-100 flex justify-end">
          <button 
            onClick={onClose}
            className="px-8 py-4 bg-gray-900 text-white rounded-2xl font-bold hover:bg-black transition-all shadow-xl"
          >
            Terminer
          </button>
        </div>
      </motion.div>
    </div>
  );
};

const WidgetCard: React.FC<{ 
  widget: Widget, 
  onDelete: (id: string) => Promise<void> | void, 
  onPreview: () => void,
  onShare: () => void,
  refreshKey: number
}> = ({ widget, onDelete, onPreview, onShare, refreshKey }) => {
  const navigate = useNavigate();
  const [isLive, setIsLive] = useState<boolean | null>(null);
  const [viewCount, setViewCount] = useState<string | null>(null);
  const [checking, setChecking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const cardRef = React.useRef<HTMLDivElement>(null);
  const [isVisible, setIsVisible] = useState(false);

  const checkStatus = async (force = false) => {
    if (checking) return;
    
    // Check cache first
    const cached = statusCache.get(widget.channelId);
    if (!force && cached && (Date.now() - cached.timestamp < CACHE_DURATION)) {
      setIsLive(cached.isLive);
      setViewCount(cached.viewCount || null);
      setError(null);
      return;
    }

    setChecking(true);
    setError(null);
    try {
      const result = await checkYouTubeStatusFree(widget.channelId);
      
      if (result.error) {
        throw new Error(result.error);
      }

      const cleanVideoId = extractVideoId(result.videoId);
      setIsLive(result.isLive);
      setViewCount(result.viewCount || null);
      
      // Update cache
      statusCache.set(widget.channelId, { 
        isLive: result.isLive, 
        videoId: cleanVideoId,
        viewCount: result.viewCount || undefined,
        timestamp: Date.now() 
      });
      saveCache();
    } catch (err) {
      console.error("Status check failed", err);
      setError(err instanceof Error ? err.message : "Erreur de vérification");
    } finally {
      setChecking(false);
    }
  };

  // Visibility Observer
  useEffect(() => {
    const observer = new IntersectionObserver(
      ([entry]) => {
        setIsVisible(entry.isIntersecting);
      },
      { threshold: 0.1 }
    );

    if (cardRef.current) {
      observer.observe(cardRef.current);
    }

    return () => observer.disconnect();
  }, []);

  // Trigger check when visible, ID changes, or manual refresh
  useEffect(() => {
    if (isVisible) {
      checkStatus();
    }
  }, [isVisible, widget.channelId, refreshKey]);

  // Periodic background check only if visible
  useEffect(() => {
    const interval = setInterval(() => {
      if (isVisible) {
        checkStatus();
      }
    }, CACHE_DURATION);
    return () => clearInterval(interval);
  }, [isVisible, widget.channelId]);

  const copyCode = () => {
    const code = `<iframe src="${window.location.origin}/widget/${widget.id}" width="100%" height="800" frameborder="0" allowfullscreen></iframe>`;
    navigator.clipboard.writeText(code);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <motion.div 
      ref={cardRef}
      layout
      initial={{ opacity: 0, scale: 0.9 }}
      animate={{ opacity: 1, scale: 1 }}
      exit={{ opacity: 0, scale: 0.9 }}
      className="group bg-white p-8 border border-gray-100 shadow-xl shadow-gray-200/40 hover:shadow-2xl hover:shadow-gray-300/50 transition-all relative overflow-hidden flex flex-col h-full"
      style={{ borderRadius: widget.borderRadius || '2.5rem', fontFamily: widget.fontFamily || 'Inter, sans-serif' }}
    >
      <div className="absolute top-0 right-0 p-6 opacity-100 lg:opacity-0 lg:group-hover:opacity-100 transition-opacity flex gap-2 z-10">
        <button 
          onClick={() => navigate(`/builder/${widget.id}`)}
          className="p-2 bg-white shadow-lg rounded-xl text-gray-400 hover:text-blue-600 transition-colors"
          title="Modifier"
        >
          <Settings className="w-5 h-5" />
        </button>
        <button 
          onClick={() => onDelete(widget.id)}
          className="p-2 bg-white shadow-lg rounded-xl text-gray-400 hover:text-red-600 transition-colors"
          title="Supprimer"
        >
          <Trash2 className="w-5 h-5" />
        </button>
      </div>

      <div className="flex justify-between items-start mb-8">
        <div 
          className="w-14 h-14 rounded-2xl flex items-center justify-center group-hover:scale-110 transition-transform overflow-hidden"
          style={{ backgroundColor: `${widget.themeColor || '#dc2626'}1a` }}
        >
          {widget.channelAvatar ? (
            <img 
              src={widget.channelAvatar} 
              alt={widget.channelTitle || widget.name} 
              className="w-full h-full object-cover"
              referrerPolicy="no-referrer"
            />
          ) : (
            <Youtube className="w-8 h-8" style={{ color: widget.themeColor || '#dc2626' }} />
          )}
        </div>
        <div className="flex flex-col items-end gap-2">
              {isLive !== null && widget.showLiveBadge !== false && (
                <div 
                  className={cn(
                    "px-3 py-1 rounded-full text-[10px] font-black uppercase tracking-widest flex items-center gap-2 shadow-sm",
                    isLive ? "text-white" : "bg-gray-100 text-gray-400"
                  )}
                  style={{ backgroundColor: isLive ? (widget.themeColor || '#dc2626') : undefined }}
                >
                  <div className={cn("w-1.5 h-1.5 rounded-full", isLive ? "bg-white animate-pulse" : "bg-gray-400")} />
                  {isLive && viewCount && widget.showViewCount && (
                    <div className="flex items-center gap-1.5 px-3 py-1 bg-red-50 text-red-600 rounded-full text-[10px] font-black uppercase tracking-widest shadow-sm">
                      <Play className="w-3 h-3 fill-current" />
                      {viewCount}
                    </div>
                  )}
                  {isLive ? (widget.customLiveText || (widget.language === 'en' ? 'LIVE' : 'EN DIRECT')) : (widget.language === 'en' ? 'OFFLINE' : 'HORS LIGNE')}
                </div>
              )}
          <button 
            onClick={() => checkStatus(true)}
            disabled={checking}
            className="text-[9px] font-bold text-gray-400 hover:text-gray-600 uppercase tracking-widest flex items-center gap-1 disabled:opacity-50"
          >
            <RefreshCw className={cn("w-3 h-3", checking && "animate-spin")} />
            {checking ? 'Vérification...' : 'Actualiser'}
          </button>
        </div>
      </div>
      
      <div className="flex-grow">
        <h3 className="text-2xl font-bold text-gray-900 mb-2 truncate pr-12">{widget.name}</h3>
        <p className="text-sm text-gray-400 font-mono mb-6 truncate">{widget.channelTitle || `ID: ${widget.channelId}`}</p>
        
        <div className="flex items-center gap-3 mb-8">
          <span className={cn(
            "px-3 py-1 rounded-full text-[10px] font-black uppercase tracking-widest",
            widget.sourceType === 'live' ? 'bg-red-100 text-red-600' : 
            widget.sourceType === 'schedule' ? 'bg-purple-100 text-purple-600' : 
            'bg-blue-100 text-blue-600'
          )}>
            {widget.sourceType === 'live' ? 'Direct' : widget.sourceType === 'schedule' ? 'Programmé' : 'Uploads'}
          </span>
          <span className="px-3 py-1 bg-gray-100 text-gray-400 rounded-full text-[10px] font-black uppercase tracking-widest">
            {widget.placeholderType}
          </span>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-4 mt-auto">
        <button 
          onClick={onPreview}
          className="flex items-center justify-center gap-2 py-3 bg-gray-900 text-white rounded-xl font-bold text-sm hover:bg-black transition-all shadow-lg hover:shadow-gray-400"
        >
          <Play className="w-4 h-4" />
          Aperçu
        </button>
        <button 
          onClick={onShare}
          className={cn(
            "flex items-center justify-center gap-2 py-3 rounded-xl font-bold text-sm transition-all border-2",
            "bg-gray-50 border-transparent text-gray-900 hover:bg-gray-100"
          )}
        >
          <ExternalLink className="w-4 h-4" />
          Partager
        </button>
      </div>
    </motion.div>
  );
};

const AdminPanel = () => {
  const { isAdmin } = useAuth();
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [widgets, setWidgets] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [activeFilter, setActiveFilter] = useState<'all' | 'admin' | 'user' | 'blocked' | 'expired'>('all');
  const [activeTab, setActiveTab] = useState<'users' | 'settings'>('users');
  const [systemSettings, setSystemSettings] = useState<any>(null);

  useEffect(() => {
    const unsub = onSnapshot(doc(db, 'system', 'settings'), (snapshot: any) => {
      if (snapshot.exists()) {
        setSystemSettings(snapshot.data());
      } else if (isAdmin) {
        // Initialize default settings
        setDoc(snapshot.ref, {
          maintenanceMode: false,
          defaultExpirationDays: 30,
          announcement: '',
          updatedAt: serverTimestamp()
        });
      }
    }, (error) => {
      handleFirestoreError(error, OperationType.GET, 'system/settings');
    });
    return () => unsub();
  }, []);

  const updateSystemSettings = async (updates: any) => {
    try {
      await setDoc(doc(db, 'system', 'settings'), {
        ...systemSettings,
        ...updates,
        updatedAt: serverTimestamp()
      }, { merge: true });
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, 'system/settings');
    }
  };
  const [isAddingUser, setIsAddingUser] = useState(false);
  const [editingExpiration, setEditingExpiration] = useState<UserProfile | null>(null);
  const [newUserEmail, setNewUserEmail] = useState('');
  const [newUserRole, setNewUserRole] = useState<'admin' | 'user'>('user');
  const [newUserExpiresIn, setNewUserExpiresIn] = useState<string>('30'); // days
  const [newUserMaxWidgets, setNewUserMaxWidgets] = useState<number>(5);
  const [newUserMaxUploadGB, setNewUserMaxUploadGB] = useState<number>(2);
  const [customExpirationDate, setCustomExpirationDate] = useState<string>('');
  const [editingUser, setEditingUser] = useState<UserProfile | null>(null);
  const [editMaxWidgets, setEditMaxWidgets] = useState<number>(5);
  const [editMaxUploadGB, setEditMaxUploadGB] = useState<number>(2);

  useEffect(() => {
    if (!isAdmin) return;
    const qUsers = query(collection(db, 'users'));
    const qWidgets = query(collection(db, 'widgets'));

    const unsubUsers = onSnapshot(qUsers, (snapshot) => {
      const data = snapshot.docs.map(doc => ({ ...doc.data() } as UserProfile));
      setUsers(data.sort((a, b) => {
        const dateA = a.createdAt instanceof Timestamp ? a.createdAt.toDate() : new Date(a.createdAt);
        const dateB = b.createdAt instanceof Timestamp ? b.createdAt.toDate() : new Date(b.createdAt);
        return dateB.getTime() - dateA.getTime();
      }));
      setLoading(false);
    }, (error) => {
      handleFirestoreError(error, OperationType.LIST, 'users');
    });

    const unsubWidgets = onSnapshot(qWidgets, (snapshot) => {
      setWidgets(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() })));
    }, (error) => {
      handleFirestoreError(error, OperationType.LIST, 'widgets');
    });

    return () => {
      unsubUsers();
      unsubWidgets();
    };
  }, [isAdmin]);

  const toggleBlock = async (user: UserProfile) => {
    try {
      await setDoc(doc(db, 'users', user.uid), {
        isBlocked: !user.isBlocked
      }, { merge: true });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `users/${user.uid}`);
    }
  };

  const setExpiration = async (uid: string, days: number) => {
    try {
      const expiresAt = new Date();
      expiresAt.setDate(expiresAt.getDate() + days);
      await setDoc(doc(db, 'users', uid), {
        expiresAt: Timestamp.fromDate(expiresAt)
      }, { merge: true });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `users/${uid}`);
    }
  };

  const handleCustomExpiration = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingExpiration || !customExpirationDate) return;
    try {
      await setDoc(doc(db, 'users', editingExpiration.uid), {
        expiresAt: Timestamp.fromDate(new Date(customExpirationDate))
      }, { merge: true });
      setEditingExpiration(null);
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `users/${editingExpiration.uid}`);
    }
  };

  const deleteUser = async (uid: string) => {
    if (!window.confirm("Êtes-vous sûr de vouloir supprimer cet utilisateur ? Cette action est irréversible.")) return;
    try {
      await deleteDoc(doc(db, 'users', uid));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `users/${uid}`);
    }
  };

  const handleAddUser = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newUserEmail) return;
    
    try {
      const expiresAt = new Date();
      expiresAt.setDate(expiresAt.getDate() + parseInt(newUserExpiresIn));
      
      const tempId = `temp_${Date.now()}`;
      const newProfile = {
        uid: tempId,
        email: newUserEmail,
        displayName: newUserEmail.split('@')[0],
        photoURL: '',
        role: newUserRole,
        isBlocked: false,
        maxWidgets: newUserMaxWidgets,
        maxUploadGB: newUserMaxUploadGB,
        createdAt: serverTimestamp(),
        lastActive: serverTimestamp(),
        expiresAt: Timestamp.fromDate(expiresAt)
      };
      
      await setDoc(doc(db, 'users', tempId), newProfile);
      setIsAddingUser(false);
      setNewUserEmail('');
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, 'users');
    }
  };

  const handleUpdateUserLimits = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingUser) return;
    try {
      await setDoc(doc(db, 'users', editingUser.uid), {
        maxWidgets: editMaxWidgets,
        maxUploadGB: editMaxUploadGB
      }, { merge: true });
      setEditingUser(null);
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `users/${editingUser.uid}`);
    }
  };

  if (!isAdmin) return <Navigate to="/" />;

  const stats = {
    total: users.length,
    active: users.filter(u => {
      const lastActive = u.lastActive?.toDate?.() || new Date(u.lastActive);
      return (new Date().getTime() - lastActive.getTime()) < 24 * 60 * 60 * 1000;
    }).length,
    blocked: users.filter(u => u.isBlocked).length,
    expired: users.filter(u => u.expiresAt && (u.expiresAt?.toDate?.() || new Date(u.expiresAt)) < new Date()).length,
    totalWidgets: widgets.length
  };

  const filteredUsers = users.filter(u => {
    const matchesSearch = u.email.toLowerCase().includes(searchQuery.toLowerCase()) || 
                         u.displayName?.toLowerCase().includes(searchQuery.toLowerCase());
    
    const isExpired = u.expiresAt && (u.expiresAt?.toDate?.() || new Date(u.expiresAt)) < new Date();
    
    if (activeFilter === 'admin') return matchesSearch && u.role === 'admin';
    if (activeFilter === 'user') return matchesSearch && u.role === 'user';
    if (activeFilter === 'blocked') return matchesSearch && u.isBlocked;
    if (activeFilter === 'expired') return matchesSearch && isExpired;
    return matchesSearch;
  });

  const StatsCard = ({ title, value, icon: Icon, color, trend }: any) => (
    <div className="bg-white p-8 rounded-[2.5rem] shadow-xl border border-gray-100 flex flex-col gap-4">
      <div className="flex justify-between items-start">
        <div className={cn("p-4 rounded-2xl", color)}>
          <Icon className="w-6 h-6" />
        </div>
        {trend && (
          <div className={cn("flex items-center gap-1 text-xs font-black uppercase tracking-widest", trend > 0 ? "text-green-600" : "text-red-600")}>
            {trend > 0 ? <ArrowUpRight className="w-4 h-4" /> : <ArrowDownRight className="w-4 h-4" />}
            {Math.abs(trend)}%
          </div>
        )}
      </div>
      <div>
        <p className="text-[10px] font-black text-gray-400 uppercase tracking-widest mb-1">{title}</p>
        <p className="text-3xl font-black text-gray-900">{value}</p>
      </div>
    </div>
  );

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-6 mb-12">
        <div>
          <h1 className="text-4xl font-black text-gray-900 tracking-tight flex items-center gap-4">
            <Shield className="w-10 h-10 text-red-600" />
            Administration
          </h1>
          <p className="text-gray-500 mt-2">Gestion complète de la plateforme et des utilisateurs</p>
        </div>
        <div className="flex gap-4">
          <div className="bg-white p-1.5 rounded-2xl shadow-lg border border-gray-100 flex gap-1">
            <button 
              onClick={() => setActiveTab('users')}
              className={cn(
                "px-6 py-3 rounded-xl font-bold text-sm transition-all",
                activeTab === 'users' ? "bg-gray-900 text-white shadow-lg" : "text-gray-500 hover:bg-gray-50"
              )}
            >
              Utilisateurs
            </button>
            <button 
              onClick={() => setActiveTab('settings')}
              className={cn(
                "px-6 py-3 rounded-xl font-bold text-sm transition-all",
                activeTab === 'settings' ? "bg-gray-900 text-white shadow-lg" : "text-gray-500 hover:bg-gray-50"
              )}
            >
              Paramètres
            </button>
          </div>
          <button 
            onClick={() => setIsAddingUser(true)}
            className="px-8 py-4 bg-red-600 text-white rounded-2xl font-black uppercase tracking-widest hover:bg-red-700 transition-all shadow-xl shadow-red-200 flex items-center gap-3"
          >
            <UserPlus className="w-5 h-5" />
            Ajouter
          </button>
        </div>
      </div>

      {activeTab === 'users' ? (
        <>
          {/* Stats Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6 mb-12">
            <StatsCard title="Total Utilisateurs" value={stats.total} icon={Users} color="bg-blue-50 text-blue-600" />
            <StatsCard title="Utilisateurs Actifs" value={stats.active} icon={UserCheck} color="bg-green-50 text-green-600" />
            <StatsCard title="Comptes Bloqués" value={stats.blocked} icon={Lock} color="bg-red-50 text-red-600" />
            <StatsCard title="Total Widgets" value={stats.totalWidgets} icon={BarChart3} color="bg-purple-50 text-purple-600" />
          </div>

      <div className="bg-white rounded-[3rem] shadow-xl border border-gray-100 overflow-hidden">
        <div className="p-8 border-b border-gray-100 bg-gray-50/50 flex flex-col lg:flex-row justify-between gap-6">
          <div className="flex flex-wrap gap-2">
            {[
              { id: 'all', label: 'Tous', icon: Users },
              { id: 'admin', label: 'Admins', icon: Shield },
              { id: 'user', label: 'Utilisateurs', icon: Users },
              { id: 'blocked', label: 'Bloqués', icon: Lock },
              { id: 'expired', label: 'Expirés', icon: Clock },
            ].map((tab) => (
              <button
                key={tab.id}
                onClick={() => setActiveFilter(tab.id as any)}
                className={cn(
                  "flex items-center gap-2 px-4 py-2 rounded-xl text-[10px] font-black uppercase tracking-widest transition-all",
                  activeFilter === tab.id 
                    ? "bg-gray-900 text-white shadow-md" 
                    : "bg-white text-gray-400 hover:text-gray-900 border border-gray-100"
                )}
              >
                <tab.icon className="w-3 h-3" />
                {tab.label}
              </button>
            ))}
          </div>
          <div className="relative flex-grow max-w-md">
            <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400" />
            <input 
              type="text"
              placeholder="Rechercher un utilisateur..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-12 pr-4 py-3 bg-white border border-gray-200 rounded-2xl focus:ring-2 focus:ring-red-500 focus:border-transparent outline-none transition-all font-medium"
            />
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="text-[10px] font-black text-gray-400 uppercase tracking-widest border-b border-gray-100">
                <th className="px-8 py-6">Utilisateur</th>
                <th className="px-8 py-6">Rôle</th>
                <th className="px-8 py-6">Limites</th>
                <th className="px-8 py-6">Widgets</th>
                <th className="px-8 py-6">Statut</th>
                <th className="px-8 py-6">Expiration</th>
                <th className="px-8 py-6">Dernière Activité</th>
                <th className="px-8 py-6 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-50">
              {loading ? (
                <tr>
                  <td colSpan={7} className="px-8 py-20 text-center">
                    <RefreshCw className="w-8 h-8 text-red-600 animate-spin mx-auto mb-4" />
                    <p className="text-gray-400 font-bold uppercase tracking-widest text-xs">Chargement des données...</p>
                  </td>
                </tr>
              ) : filteredUsers.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-8 py-20 text-center">
                    <p className="text-gray-400 font-bold uppercase tracking-widest text-xs">Aucun utilisateur trouvé</p>
                  </td>
                </tr>
              ) : filteredUsers.map((u) => {
                const userWidgets = widgets.filter(w => w.userId === u.uid);
                const expiresAtDate = u.expiresAt instanceof Timestamp ? u.expiresAt.toDate() : (u.expiresAt ? new Date(u.expiresAt) : null);
                const isExpired = expiresAtDate ? expiresAtDate < new Date() : false;
                
                return (
                  <tr key={u.uid} className="hover:bg-gray-50/50 transition-colors group">
                    <td className="px-8 py-6">
                      <div className="flex items-center gap-4">
                        <div className="w-10 h-10 rounded-xl bg-gray-100 overflow-hidden flex-shrink-0">
                          {u.photoURL ? (
                            <img src={u.photoURL} alt="" className="w-full h-full object-cover" referrerPolicy="no-referrer" />
                          ) : (
                            <div className="w-full h-full flex items-center justify-center text-gray-400">
                              <Users className="w-5 h-5" />
                            </div>
                          )}
                        </div>
                        <div>
                          <p className="font-bold text-gray-900">{u.displayName || 'Sans nom'}</p>
                          <p className="text-xs text-gray-400 font-mono">{u.email}</p>
                        </div>
                      </div>
                    </td>
                    <td className="px-8 py-6">
                      <span className={cn(
                        "px-3 py-1 rounded-full text-[10px] font-black uppercase tracking-widest",
                        u.role === 'admin' ? 'bg-purple-100 text-purple-600' : 'bg-blue-100 text-blue-600'
                      )}>
                        {u.role}
                      </span>
                    </td>
                    <td className="px-8 py-6">
                      <div className="flex flex-col gap-1">
                        <p className="text-[10px] font-black text-gray-400 uppercase tracking-widest">Widgets: <span className="text-gray-900">{u.maxWidgets || 5}</span></p>
                        <p className="text-[10px] font-black text-gray-400 uppercase tracking-widest">Upload: <span className="text-gray-900">{u.maxUploadGB || 2} GB</span></p>
                        <button 
                          onClick={() => {
                            setEditingUser(u);
                            setEditMaxWidgets(u.maxWidgets || 5);
                            setEditMaxUploadGB(u.maxUploadGB || 2);
                          }}
                          className="text-[9px] font-black text-red-600 hover:text-red-700 uppercase tracking-widest text-left"
                        >
                          Modifier
                        </button>
                      </div>
                    </td>
                    <td className="px-8 py-6">
                      <div className="flex items-center gap-2 text-gray-600 font-bold">
                        <BarChart3 className="w-4 h-4 text-gray-400" />
                        {userWidgets.length}
                      </div>
                    </td>
                    <td className="px-8 py-6">
                      <div className="flex items-center gap-2">
                        {u.isBlocked ? (
                          <span className="flex items-center gap-1.5 text-red-600 text-[10px] font-black uppercase tracking-widest">
                            <Lock className="w-3 h-3" />
                            Bloqué
                          </span>
                        ) : isExpired ? (
                          <span className="flex items-center gap-1.5 text-orange-600 text-[10px] font-black uppercase tracking-widest">
                            <Clock className="w-3 h-3" />
                            Expiré
                          </span>
                        ) : (
                          <span className="flex items-center gap-1.5 text-green-600 text-[10px] font-black uppercase tracking-widest">
                            <UserCheck className="w-3 h-3" />
                            Actif
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="px-8 py-6">
                      <div className="flex flex-col gap-1">
                        <p className="text-sm font-bold text-gray-900">
                          {expiresAtDate ? expiresAtDate.toLocaleDateString() : 'Illimité'}
                        </p>
                        <div className="flex gap-2">
                          <button 
                            onClick={() => setExpiration(u.uid, 7)}
                            className="text-[9px] font-black text-gray-400 hover:text-gray-900 uppercase tracking-widest"
                          >
                            +7j
                          </button>
                          <button 
                            onClick={() => setExpiration(u.uid, 30)}
                            className="text-[9px] font-black text-gray-400 hover:text-gray-900 uppercase tracking-widest"
                          >
                            +30j
                          </button>
                          <button 
                            onClick={() => {
                              setEditingExpiration(u);
                              setCustomExpirationDate(expiresAtDate ? expiresAtDate.toISOString().split('T')[0] : '');
                            }}
                            className="text-[9px] font-black text-red-600 hover:text-red-700 uppercase tracking-widest"
                          >
                            Modifier
                          </button>
                        </div>
                      </div>
                    </td>
                    <td className="px-8 py-6">
                      <div className="flex items-center gap-2 text-gray-400">
                        <History className="w-4 h-4" />
                        <span className="text-xs font-medium">
                          {u.lastActive ? (u.lastActive instanceof Timestamp ? u.lastActive.toDate() : new Date(u.lastActive)).toLocaleString() : 'Jamais'}
                        </span>
                      </div>
                    </td>
                    <td className="px-8 py-6 text-right">
                      <div className="flex justify-end gap-2">
                        <button 
                          onClick={() => toggleBlock(u)}
                          className={cn(
                            "p-2 rounded-xl transition-all",
                            u.isBlocked ? "bg-green-50 text-green-600 hover:bg-green-100" : "bg-red-50 text-red-600 hover:bg-red-100"
                          )}
                          title={u.isBlocked ? "Débloquer" : "Bloquer"}
                        >
                          {u.isBlocked ? <Unlock className="w-5 h-5" /> : <UserX className="w-5 h-5" />}
                        </button>
                        <button 
                          onClick={() => deleteUser(u.uid)}
                          className="p-2 bg-gray-50 text-gray-400 hover:bg-red-50 hover:text-red-600 rounded-xl transition-all"
                          title="Supprimer"
                        >
                          <Trash2 className="w-5 h-5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
        </>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-12">
          <div className="bg-white p-10 rounded-[3rem] shadow-2xl border border-gray-100">
            <h2 className="text-2xl font-black text-gray-900 mb-8 flex items-center gap-4">
              <Settings className="w-8 h-8 text-red-600" />
              Paramètres Système
            </h2>
            
            <div className="space-y-10">
              <div className="flex items-center justify-between p-6 bg-gray-50 rounded-3xl">
                <div>
                  <p className="font-black text-gray-900 uppercase tracking-widest text-xs mb-1">Mode Maintenance</p>
                  <p className="text-sm text-gray-500">Bloque l'accès à la plateforme pour tous les utilisateurs non-admin.</p>
                </div>
                <button 
                  onClick={() => updateSystemSettings({ maintenanceMode: !systemSettings?.maintenanceMode })}
                  className={cn(
                    "w-16 h-8 rounded-full transition-all relative",
                    systemSettings?.maintenanceMode ? "bg-red-600" : "bg-gray-200"
                  )}
                >
                  <div className={cn(
                    "absolute top-1 w-6 h-6 bg-white rounded-full transition-all shadow-md",
                    systemSettings?.maintenanceMode ? "left-9" : "left-1"
                  )} />
                </button>
              </div>

              <div>
                <label className="block text-[10px] font-black text-gray-400 uppercase tracking-widest mb-4 px-1">Annonce Globale</label>
                <textarea 
                  value={systemSettings?.announcement || ''}
                  onChange={(e) => updateSystemSettings({ announcement: e.target.value })}
                  placeholder="Message affiché à tous les utilisateurs..."
                  className="w-full px-8 py-6 bg-gray-50 border-2 border-transparent focus:border-red-600 focus:bg-white rounded-[2rem] outline-none transition-all font-bold text-gray-900 min-h-[150px] resize-none"
                />
              </div>

              <div>
                <label className="block text-[10px] font-black text-gray-400 uppercase tracking-widest mb-4 px-1">Expiration par défaut (jours)</label>
                <input 
                  type="number"
                  value={systemSettings?.defaultExpirationDays || 30}
                  onChange={(e) => updateSystemSettings({ defaultExpirationDays: parseInt(e.target.value) })}
                  className="w-full px-8 py-6 bg-gray-50 border-2 border-transparent focus:border-red-600 focus:bg-white rounded-[2rem] outline-none transition-all font-bold text-gray-900"
                />
              </div>
            </div>
          </div>

          <div className="bg-gray-900 p-10 rounded-[3rem] shadow-2xl text-white">
            <h2 className="text-2xl font-black mb-8 flex items-center gap-4">
              <Activity className="w-8 h-8 text-red-500" />
              État du Système
            </h2>
            
            <div className="space-y-6">
              <div className="p-6 bg-white/5 rounded-3xl border border-white/10">
                <p className="text-[10px] font-black text-gray-400 uppercase tracking-widest mb-2">Dernière mise à jour</p>
                <p className="text-xl font-bold">
                  {systemSettings?.updatedAt ? (systemSettings.updatedAt?.toDate?.() || new Date(systemSettings.updatedAt)).toLocaleString() : 'N/A'}
                </p>
              </div>
              
              <div className="grid grid-cols-2 gap-6">
                <div className="p-6 bg-white/5 rounded-3xl border border-white/10">
                  <p className="text-[10px] font-black text-gray-400 uppercase tracking-widest mb-2">Version</p>
                  <p className="text-xl font-bold">v2.4.0</p>
                </div>
                <div className="p-6 bg-white/5 rounded-3xl border border-white/10">
                  <p className="text-[10px] font-black text-gray-400 uppercase tracking-widest mb-2">Base de données</p>
                  <p className="text-xl font-bold text-green-400 flex items-center gap-2">
                    <div className="w-2 h-2 bg-green-400 rounded-full animate-pulse" />
                    En ligne
                  </p>
                </div>
              </div>

              <div className="p-8 bg-red-600/10 rounded-[2rem] border border-red-600/20 mt-8">
                <p className="font-bold text-red-400 mb-2">Note Administrateur</p>
                <p className="text-sm text-gray-300 leading-relaxed">
                  Le mode maintenance déconnecte immédiatement tous les utilisateurs non-administrateurs. Utilisez cette fonction avec précaution lors des mises à jour majeures.
                </p>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Edit User Limits Modal */}
      <AnimatePresence>
        {editingUser && (
          <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
            <motion.div 
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setEditingUser(null)}
              className="absolute inset-0 bg-black/60 backdrop-blur-md"
            />
            <motion.div 
              initial={{ scale: 0.9, opacity: 0, y: 20 }}
              animate={{ scale: 1, opacity: 1, y: 0 }}
              exit={{ scale: 0.9, opacity: 0, y: 20 }}
              className="relative w-full max-w-md bg-white rounded-[3rem] shadow-2xl overflow-hidden"
            >
              <div className="p-10">
                <h2 className="text-2xl font-black text-gray-900 mb-6">Modifier les limites</h2>
                <p className="text-gray-500 mb-8 text-sm">Définissez les limites pour <strong>{editingUser.displayName || editingUser.email}</strong>.</p>
                <form onSubmit={handleUpdateUserLimits} className="space-y-6">
                  <div>
                    <label className="block text-[10px] font-black text-gray-400 uppercase tracking-widest mb-3">Nombre maximum de widgets</label>
                    <input 
                      type="number"
                      min="1"
                      required
                      value={editMaxWidgets}
                      onChange={(e) => setEditMaxWidgets(parseInt(e.target.value))}
                      className="w-full px-6 py-4 bg-gray-50 border-2 border-transparent focus:border-red-600 focus:bg-white rounded-2xl outline-none transition-all font-bold text-gray-900"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-black text-gray-400 uppercase tracking-widest mb-3">Limite d'upload (GB)</label>
                    <input 
                      type="number"
                      min="0.1"
                      step="0.1"
                      required
                      value={editMaxUploadGB}
                      onChange={(e) => setEditMaxUploadGB(parseFloat(e.target.value))}
                      className="w-full px-6 py-4 bg-gray-50 border-2 border-transparent focus:border-red-600 focus:bg-white rounded-2xl outline-none transition-all font-bold text-gray-900"
                    />
                  </div>
                  <div className="flex gap-4 pt-4">
                    <button 
                      type="button"
                      onClick={() => setEditingUser(null)}
                      className="flex-1 px-6 py-4 bg-gray-100 text-gray-600 rounded-2xl font-bold hover:bg-gray-200 transition-all"
                    >
                      Annuler
                    </button>
                    <button 
                      type="submit"
                      className="flex-1 px-6 py-4 bg-red-600 text-white rounded-2xl font-bold hover:bg-red-700 transition-all shadow-lg shadow-red-600/20"
                    >
                      Enregistrer
                    </button>
                  </div>
                </form>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
      <AnimatePresence>
        {editingExpiration && (
          <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
            <motion.div 
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setEditingExpiration(null)}
              className="absolute inset-0 bg-black/60 backdrop-blur-md"
            />
            <motion.div 
              initial={{ scale: 0.9, opacity: 0, y: 20 }}
              animate={{ scale: 1, opacity: 1, y: 0 }}
              exit={{ scale: 0.9, opacity: 0, y: 20 }}
              className="relative w-full max-w-md bg-white rounded-[3rem] shadow-2xl overflow-hidden"
            >
              <div className="p-10">
                <h2 className="text-2xl font-black text-gray-900 mb-6">Modifier l'expiration</h2>
                <p className="text-gray-500 mb-8 text-sm">Définissez une date d'expiration personnalisée pour <strong>{editingExpiration.displayName || editingExpiration.email}</strong>.</p>
                <form onSubmit={handleCustomExpiration} className="space-y-6">
                  <div>
                    <label className="block text-[10px] font-black text-gray-400 uppercase tracking-widest mb-3">Nouvelle date d'expiration</label>
                    <input 
                      type="date"
                      required
                      value={customExpirationDate}
                      onChange={(e) => setCustomExpirationDate(e.target.value)}
                      className="w-full px-6 py-4 bg-gray-50 border-2 border-transparent focus:border-red-600 focus:bg-white rounded-2xl outline-none transition-all font-bold text-gray-900"
                    />
                  </div>
                  <div className="flex gap-4 pt-4">
                    <button 
                      type="button"
                      onClick={() => setEditingExpiration(null)}
                      className="flex-1 px-6 py-4 bg-gray-100 text-gray-600 rounded-2xl font-bold hover:bg-gray-200 transition-all"
                    >
                      Annuler
                    </button>
                    <button 
                      type="submit"
                      className="flex-1 px-6 py-4 bg-red-600 text-white rounded-2xl font-bold hover:bg-red-700 transition-all shadow-lg shadow-red-600/20"
                    >
                      Enregistrer
                    </button>
                  </div>
                </form>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Add User Modal */}
      <AnimatePresence>
        {isAddingUser && (
          <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 sm:p-6">
            <motion.div 
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setIsAddingUser(false)}
              className="absolute inset-0 bg-black/60 backdrop-blur-md"
            />
            <motion.div 
              initial={{ scale: 0.9, opacity: 0, y: 20 }}
              animate={{ scale: 1, opacity: 1, y: 0 }}
              exit={{ scale: 0.9, opacity: 0, y: 20 }}
              className="relative w-full max-w-lg bg-white rounded-[3rem] shadow-2xl overflow-hidden"
            >
              <div className="p-10">
                <div className="flex justify-between items-center mb-8">
                  <h2 className="text-3xl font-black text-gray-900 tracking-tight">Ajouter un Utilisateur</h2>
                  <button 
                    onClick={() => setIsAddingUser(false)}
                    className="p-3 hover:bg-gray-100 rounded-2xl transition-colors"
                  >
                    <X className="w-6 h-6 text-gray-400" />
                  </button>
                </div>

                <form onSubmit={handleAddUser} className="space-y-6">
                  <div>
                    <label className="block text-[10px] font-black text-gray-400 uppercase tracking-widest mb-3 px-1">Email de l'utilisateur</label>
                    <input 
                      type="email"
                      required
                      value={newUserEmail}
                      onChange={(e) => setNewUserEmail(e.target.value)}
                      placeholder="exemple@email.com"
                      className="w-full px-6 py-4 bg-gray-50 border-2 border-transparent focus:border-red-600 focus:bg-white rounded-2xl outline-none transition-all font-bold text-gray-900"
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-6">
                    <div>
                      <label className="block text-[10px] font-black text-gray-400 uppercase tracking-widest mb-3 px-1">Rôle</label>
                      <select 
                        value={newUserRole}
                        onChange={(e) => setNewUserRole(e.target.value as 'admin' | 'user')}
                        className="w-full px-6 py-4 bg-gray-50 border-2 border-transparent focus:border-red-600 focus:bg-white rounded-2xl outline-none transition-all font-bold text-gray-900 appearance-none"
                      >
                        <option value="user">Utilisateur</option>
                        <option value="admin">Administrateur</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-[10px] font-black text-gray-400 uppercase tracking-widest mb-3 px-1">Durée d'accès (jours)</label>
                      <input 
                        type="number"
                        min="1"
                        value={newUserExpiresIn}
                        onChange={(e) => setNewUserExpiresIn(e.target.value)}
                        className="w-full px-6 py-4 bg-gray-50 border-2 border-transparent focus:border-red-600 focus:bg-white rounded-2xl outline-none transition-all font-bold text-gray-900"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-6">
                    <div>
                      <label className="block text-[10px] font-black text-gray-400 uppercase tracking-widest mb-3 px-1">Max Widgets</label>
                      <input 
                        type="number"
                        min="1"
                        value={newUserMaxWidgets}
                        onChange={(e) => setNewUserMaxWidgets(parseInt(e.target.value))}
                        className="w-full px-6 py-4 bg-gray-50 border-2 border-transparent focus:border-red-600 focus:bg-white rounded-2xl outline-none transition-all font-bold text-gray-900"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-black text-gray-400 uppercase tracking-widest mb-3 px-1">Max Upload (GB)</label>
                      <input 
                        type="number"
                        min="0.1"
                        step="0.1"
                        value={newUserMaxUploadGB}
                        onChange={(e) => setNewUserMaxUploadGB(parseFloat(e.target.value))}
                        className="w-full px-6 py-4 bg-gray-50 border-2 border-transparent focus:border-red-600 focus:bg-white rounded-2xl outline-none transition-all font-bold text-gray-900"
                      />
                    </div>
                  </div>

                  <button 
                    type="submit"
                    className="w-full py-5 bg-gray-900 text-white rounded-2xl font-bold hover:bg-black transition-all shadow-xl mt-4"
                  >
                    Créer le profil
                  </button>
                </form>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
};

const Dashboard = () => {
  const { user, isAdmin } = useAuth();
  const [widgets, setWidgets] = useState<Widget[]>([]);
  const [loading, setLoading] = useState(true);
  const [previewWidget, setPreviewWidget] = useState<Widget | null>(null);
  const [shareWidget, setShareWidget] = useState<Widget | null>(null);
  const [deletingWidgetId, setDeletingWidgetId] = useState<string | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);
  const navigate = useNavigate();

  useEffect(() => {
    if (!user) return;
    const q = query(collection(db, 'widgets'), where('userId', '==', user.uid));
    const unsubscribe = onSnapshot(q, (snapshot) => {
      const data = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Widget));
      setWidgets(data.sort((a, b) => b.createdAt?.seconds - a.createdAt?.seconds));
      setLoading(false);
    }, (error) => {
      handleFirestoreError(error, OperationType.LIST, 'widgets');
    });
    return unsubscribe;
  }, [user]);

  const deleteWidget = async (id: string) => {
    try {
      await deleteDoc(doc(db, 'widgets', id));
      setDeletingWidgetId(null);
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `widgets/${id}`);
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-6 mb-12">
        <div>
          <h1 className="text-4xl font-black text-gray-900 tracking-tight">Mes Widgets</h1>
          <p className="text-gray-500 mt-2">Gérez vos intégrations YouTube Live</p>
        </div>
        <div className="flex items-center gap-4">
          {isAdmin && (
            <button 
              onClick={() => navigate('/admin')}
              className="hidden sm:flex items-center gap-2 px-6 py-3 bg-white border border-gray-100 text-gray-900 rounded-2xl font-bold hover:bg-gray-50 transition-all shadow-sm"
            >
              <Shield className="w-4 h-4 text-red-600" />
              Admin
            </button>
          )}
          <button 
            onClick={() => {
              statusCache.clear();
              localStorage.removeItem(CACHE_KEY);
              setRefreshKey(prev => prev + 1);
            }}
            className="hidden sm:flex items-center gap-2 px-6 py-3 bg-white border border-gray-100 text-gray-400 rounded-2xl font-bold hover:text-gray-900 transition-all shadow-sm"
          >
            <RefreshCw className="w-4 h-4" />
            Actualiser Tout
          </button>
          <button 
            onClick={() => navigate('/builder')}
            className="flex items-center gap-2 px-6 py-3 bg-red-600 text-white rounded-2xl font-bold hover:bg-red-700 transition-all shadow-lg shadow-red-200"
          >
            <Plus className="w-5 h-5" />
            Nouveau Widget
          </button>
        </div>
      </div>

      {widgets.length === 0 ? (
        <div className="bg-white border-2 border-dashed border-gray-200 rounded-[3rem] p-20 text-center">
          <div className="w-20 h-20 bg-gray-50 rounded-full flex items-center justify-center mx-auto mb-6">
            <Monitor className="w-10 h-10 text-gray-300" />
          </div>
          <h3 className="text-2xl font-bold text-gray-900 mb-2">Aucun widget créé</h3>
          <p className="text-gray-500 mb-8 max-w-sm mx-auto">Commencez par créer votre premier widget pour diffuser vos lives YouTube sur votre site.</p>
          <button 
            onClick={() => navigate('/builder')}
            className="text-red-600 font-bold hover:underline"
          >
            Créer mon premier widget →
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
          <AnimatePresence mode="popLayout">
            {widgets.map((widget) => (
              <WidgetCard 
                key={widget.id} 
                widget={widget} 
                onDelete={(id) => setDeletingWidgetId(id)} 
                onPreview={() => setPreviewWidget(widget)}
                onShare={() => setShareWidget(widget)}
                refreshKey={refreshKey}
              />
            ))}
          </AnimatePresence>
        </div>
      )}

      {/* Share Modal */}
      <AnimatePresence>
        {shareWidget && (
          <ShareModal 
            widget={shareWidget} 
            onClose={() => setShareWidget(null)} 
          />
        )}
      </AnimatePresence>

      {/* Preview Modal */}
      <AnimatePresence>
        {previewWidget && (
          <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 sm:p-6">
            <motion.div 
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setPreviewWidget(null)}
              className="absolute inset-0 bg-black/90 backdrop-blur-sm"
            />
            <motion.div 
              initial={{ opacity: 0, scale: 0.9, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.9, y: 20 }}
              className="relative w-full max-w-4xl bg-gray-900 rounded-[2.5rem] overflow-hidden shadow-2xl border border-white/10"
            >
              <div className="absolute top-6 right-6 z-10 flex gap-2">
                <button 
                  onClick={() => window.open(`/widget/${previewWidget.id}`, '_blank')}
                  className="p-3 bg-white/10 hover:bg-white/20 text-white rounded-xl backdrop-blur-md transition-all"
                  title="Ouvrir dans un nouvel onglet"
                >
                  <ExternalLink className="w-5 h-5" />
                </button>
                <button 
                  onClick={() => setPreviewWidget(null)}
                  className="p-3 bg-red-600 hover:bg-red-700 text-white rounded-xl shadow-xl transition-all"
                  title="Fermer"
                >
                  <Plus className="w-5 h-5 rotate-45" />
                </button>
              </div>

              <div className="aspect-video w-full bg-black">
                <WidgetEmbed previewData={previewWidget} />
              </div>

              <div className="p-8 bg-gray-900 border-t border-white/5">
                <div className="flex items-center justify-between">
                  <div>
                    <h3 className="text-2xl font-black text-white tracking-tight">{previewWidget.name}</h3>
                    <p className="text-white/40 text-xs font-bold uppercase tracking-widest mt-1">ID Chaîne: {previewWidget.channelId}</p>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="px-4 py-2 bg-white/5 text-white/60 rounded-xl text-[10px] font-black uppercase tracking-widest border border-white/10">
                      Mode Aperçu Réel
                    </span>
                  </div>
                </div>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Delete Confirmation Modal */}
      <AnimatePresence>
        {deletingWidgetId && (
          <div className="fixed inset-0 z-[110] flex items-center justify-center p-4">
            <motion.div 
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setDeletingWidgetId(null)}
              className="absolute inset-0 bg-black/60 backdrop-blur-sm"
            />
            <motion.div 
              initial={{ opacity: 0, scale: 0.95, y: 10 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 10 }}
              className="relative w-full max-w-md bg-white rounded-[2rem] p-8 shadow-2xl overflow-hidden"
            >
              <div className="w-16 h-16 bg-red-50 rounded-2xl flex items-center justify-center mb-6">
                <Trash2 className="w-8 h-8 text-red-600" />
              </div>
              <h3 className="text-2xl font-black text-gray-900 mb-2 tracking-tight">Supprimer le widget ?</h3>
              <p className="text-gray-500 mb-8">Cette action est irréversible. Toutes les configurations et statistiques liées à ce widget seront définitivement supprimées.</p>
              
              <div className="flex gap-3">
                <button 
                  onClick={() => setDeletingWidgetId(null)}
                  className="flex-1 py-4 bg-gray-100 text-gray-900 rounded-2xl font-bold hover:bg-gray-200 transition-all"
                >
                  Annuler
                </button>
                <button 
                  onClick={() => deleteWidget(deletingWidgetId)}
                  className="flex-1 py-4 bg-red-600 text-white rounded-2xl font-bold hover:bg-red-700 transition-all shadow-lg shadow-red-200"
                >
                  Supprimer
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
};

const WidgetBuilder = () => {
  const { user, profile } = useAuth();
  const { id } = useParams();
  const navigate = useNavigate();
  const [loading, setLoading] = useState(!!id);
  const [saving, setSaving] = useState(false);
  const [verifyingChannel, setVerifyingChannel] = useState(false);
  const [channelInfo, setChannelInfo] = useState<{title: string, exists: boolean} | null>(null);
  const [localVideos, setLocalVideos] = useState<VideoFile[]>([]);
  const [uploadingVideo, setUploadingVideo] = useState(false);
  const [previewState, setPreviewState] = useState<'auto' | 'live' | 'offline' | 'countdown'>('auto');
  const [widgetsCount, setWidgetsCount] = useState(0);

  useEffect(() => {
    if (!user) return;
    const q = query(collection(db, 'widgets'), where('userId', '==', user.uid));
    const unsub = onSnapshot(q, (snapshot) => {
      setWidgetsCount(snapshot.docs.length);
    });
    return () => unsub();
  }, [user]);

  useEffect(() => {
    const loadLocalVideos = async () => {
      const videos = await getAllVideos();
      setLocalVideos(videos);
    };
    loadLocalVideos();
  }, []);

  const handleVideoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    // Check upload limit
    const currentSizeGB = localVideos.reduce((acc, v) => acc + v.size, 0) / (1024 * 1024 * 1024);
    const newSizeGB = currentSizeGB + (file.size / (1024 * 1024 * 1024));
    const maxGB = profile?.maxUploadGB || 2;

    if (newSizeGB > maxGB) {
      alert(`Limite d'upload atteinte. Vous avez utilisé ${currentSizeGB.toFixed(2)} GB sur ${maxGB} GB autorisés.`);
      return;
    }

    try {
      setUploadingVideo(true);
      
      // Save to IndexedDB (Primary for static mode)
      const videoId = await saveVideo(file);
      const videos = await getAllVideos();
      setLocalVideos(videos);
      
      // If sourceType is upload, automatically add to scheduled broadcasts if empty
      if (formData.sourceType === 'upload' && (formData.scheduledBroadcasts || []).length === 0) {
        const now = new Date();
        now.setMinutes(now.getMinutes() + 1); // Start in 1 minute
        const startTime = now.toISOString().slice(0, 16);
        
        setFormData(prev => ({
          ...prev,
          scheduledBroadcasts: [
            ...(prev.scheduledBroadcasts || []),
            {
              id: crypto.randomUUID(),
              videoId: videoId,
              title: file.name,
              startTime: startTime,
              isLocal: true,
              serverUrl: null
            }
          ]
        }));
      }
    } catch (error) {
      console.error("Video upload failed", error);
    } finally {
      setUploadingVideo(false);
    }
  };

  const handleDeleteLocalVideo = async (videoId: string) => {
    await deleteVideo(videoId);
    const videos = await getAllVideos();
    setLocalVideos(videos);
    
    // Remove from scheduled broadcasts
    setFormData(prev => ({
      ...prev,
      scheduledBroadcasts: (prev.scheduledBroadcasts || []).filter(b => b.videoId !== videoId)
    }));
  };

  const verifyChannel = async () => {
    if (!formData.channelId || verifyingChannel) return;
    setVerifyingChannel(true);
    setChannelInfo(null);
    try {
      const result = await checkYouTubeStatusFree(formData.channelId);
      
      if (result.error) {
        throw new Error(result.error);
      }
      
      setChannelInfo({
        exists: true,
        title: result.channelTitle
      });

      setFormData(prev => ({
        ...prev,
        name: prev.name || result.channelTitle || prev.name,
        channelTitle: result.channelTitle || prev.channelTitle,
        channelAvatar: result.avatarUrl || prev.channelAvatar,
        canonicalChannelId: result.canonicalChannelId || prev.canonicalChannelId,
        manualLiveVideoId: prev.manualLiveVideoId || result.videoId || prev.manualLiveVideoId
      }));
    } catch (err) {
      console.error("Channel verification failed", err);
      alert("La vérification de la chaîne a échoué. Vérifiez l'ID ou le handle de la chaîne.");
    } finally {
      setVerifyingChannel(false);
    }
  };

  const [formData, setFormData] = useState<Omit<Widget, 'id' | 'userId' | 'createdAt'>>({
    name: '',
    channelId: '',
    sourceType: 'live',
    placeholderType: 'image',
    placeholderUrl: 'https://picsum.photos/seed/stream/1280/720',
    placeholderBase64: '',
    themeColor: '#dc2626',
    customLiveText: 'Bientôt en direct',
    showChannelName: true,
    borderRadius: '1.5rem',
    fontFamily: 'Inter, sans-serif',
    animationStyle: 'pulse',
    showViewCount: true,
    showChat: false,
    customCss: '',
    autoRefresh: true,
    refreshInterval: 5,
    language: 'fr',
    scheduledBroadcasts: [],
    channelAvatar: '',
    channelTitle: '',
    loopUploadedVideos: true,
    canonicalChannelId: '',
    manualLiveVideoId: '',
    showLiveBadge: true,
    serverVideoUrl: ''
  });

  const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (file.size > 1024 * 1024) { // 1MB limit for base64
      alert("L'image est trop volumineuse (max 1Mo)");
      return;
    }

    const reader = new FileReader();
    reader.onloadend = () => {
      setFormData({ ...formData, placeholderBase64: reader.result as string, placeholderType: 'image' });
    };
    reader.readAsDataURL(file);
  };

  const addBroadcast = () => {
    const newBroadcast: ScheduledBroadcast = {
      id: Math.random().toString(36).substr(2, 9),
      videoId: '',
      startTime: new Date().toISOString().slice(0, 16),
      title: ''
    };
    setFormData({
      ...formData,
      scheduledBroadcasts: [...(formData.scheduledBroadcasts || []), newBroadcast]
    });
  };

  const updateBroadcast = (id: string, updates: Partial<ScheduledBroadcast>) => {
    setFormData({
      ...formData,
      scheduledBroadcasts: (formData.scheduledBroadcasts || []).map(b => b.id === id ? { ...b, ...updates } : b)
    });
  };

  const removeBroadcast = (id: string) => {
    setFormData({
      ...formData,
      scheduledBroadcasts: (formData.scheduledBroadcasts || []).filter(b => b.id !== id)
    });
  };

  useEffect(() => {
    if (!id) return;
    const fetchWidget = async () => {
      try {
        const docRef = doc(db, 'widgets', id);
        const docSnap = await getDoc(docRef);
        if (docSnap.exists()) {
          const data = docSnap.data() as Widget;
          setFormData({
            name: data.name,
            channelId: data.channelId,
            sourceType: data.sourceType,
            placeholderType: data.placeholderType,
            placeholderUrl: data.placeholderUrl,
            placeholderBase64: data.placeholderBase64 || '',
            themeColor: data.themeColor || '#dc2626',
            customLiveText: data.customLiveText || 'Bientôt en direct',
            showChannelName: data.showChannelName ?? true,
            borderRadius: data.borderRadius || '1.5rem',
            fontFamily: data.fontFamily || 'Inter, sans-serif',
            animationStyle: data.animationStyle || 'pulse',
            showViewCount: data.showViewCount ?? true,
            language: data.language || 'fr',
            scheduledBroadcasts: data.scheduledBroadcasts || []
          });
        }
      } catch (error) {
        handleFirestoreError(error, OperationType.GET, `widgets/${id}`);
      } finally {
        setLoading(false);
      }
    };
    fetchWidget();
  }, [id]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;

    // Check widgets limit
    if (!id && widgetsCount >= (profile?.maxWidgets || 5)) {
      alert(`Limite de widgets atteinte. Vous pouvez créer au maximum ${profile?.maxWidgets || 5} widgets.`);
      return;
    }
    
    try {
      setSaving(true);
      
      // Cleanup channelId
      let cleanChannelId = formData.channelId.trim();
      if (cleanChannelId.includes('youtube.com/')) {
        const handleMatch = cleanChannelId.match(/@([^/?]+)/);
        const idMatch = cleanChannelId.match(/channel\/([^/?]+)/);
        if (handleMatch) cleanChannelId = `@${handleMatch[1]}`;
        else if (idMatch) cleanChannelId = idMatch[1];
      }

      const docRef = id ? doc(db, 'widgets', id) : doc(collection(db, 'widgets'));
      const widgetData: any = {
        ...formData,
        channelId: cleanChannelId,
        userId: user.uid,
      };

      if (!id) {
        widgetData.createdAt = serverTimestamp();
      }

      await setDoc(docRef, widgetData, { merge: true });
      navigate('/');
    } catch (error) {
      handleFirestoreError(error, id ? OperationType.UPDATE : OperationType.CREATE, 'widgets');
    } finally {
      setSaving(false);
    }
  };

  if (loading) return (
    <div className="flex flex-col items-center justify-center min-h-screen gap-4">
      <div className="w-12 h-12 border-4 border-red-600/20 border-t-red-600 rounded-full animate-spin" />
      <span className="text-gray-400 font-bold uppercase tracking-widest text-xs">Chargement...</span>
    </div>
  );

  return (
    <div className="max-w-6xl mx-auto px-4 py-16">
      <div className="flex items-center justify-between mb-12">
        <button 
          onClick={() => navigate('/')}
          className="text-gray-400 hover:text-gray-900 font-black uppercase tracking-widest text-xs flex items-center gap-3 transition-all"
        >
          <div className="w-8 h-8 bg-white border border-gray-100 rounded-lg flex items-center justify-center shadow-sm">
            <ChevronRight className="w-4 h-4 rotate-180" />
          </div>
          Tableau de bord
        </button>
        
        <div className="flex items-center gap-3 px-4 py-2 bg-green-50 text-green-600 rounded-full text-[10px] font-black uppercase tracking-widest">
          <div className="w-1.5 h-1.5 bg-green-600 rounded-full animate-pulse" />
          Éditeur Pro Actif
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-12">
        {/* Form */}
        <div className="lg:col-span-7 space-y-8">
          <div className="bg-white rounded-[3rem] p-10 md:p-14 border border-gray-100 shadow-2xl shadow-gray-200/50">
            <h1 className="text-5xl font-black text-gray-900 mb-4 tracking-tighter">
              {id ? 'Édition' : 'Configuration'}
            </h1>
            <p className="text-gray-500 mb-12 text-lg">Personnalisez chaque détail de votre widget de streaming.</p>

            <form onSubmit={handleSubmit} className="space-y-12">
              <section className="space-y-8">
                <div className="flex items-center gap-4 mb-6">
                  <div className="w-8 h-8 bg-gray-900 text-white rounded-lg flex items-center justify-center text-xs font-black">01</div>
                  <h3 className="text-sm font-black text-gray-900 uppercase tracking-[0.2em]">Identité & Source</h3>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                  <div className="space-y-2">
                    <label className="text-[10px] font-black text-gray-400 uppercase tracking-widest ml-1">Nom du Widget</label>
                    <input 
                      required
                      type="text"
                      value={formData.name}
                      onChange={e => setFormData({...formData, name: e.target.value})}
                      placeholder="Ex: Gaming Live"
                      className="w-full px-6 py-4 bg-gray-50 border-2 border-transparent focus:border-red-600 focus:bg-white rounded-2xl outline-none transition-all font-bold text-gray-900"
                    />
                  </div>
                  <div className="space-y-2">
                    <label className="text-[10px] font-black text-gray-400 uppercase tracking-widest ml-1">ID ou Handle Chaîne YouTube</label>
                    <div className="relative">
                      <input 
                        required
                        type="text"
                        value={formData.channelId}
                        onChange={e => {
                          setFormData({...formData, channelId: e.target.value});
                          setChannelInfo(null);
                        }}
                        placeholder="Ex: UC... ou @nom_chaine"
                        className="w-full px-6 py-4 bg-gray-50 border-2 border-transparent focus:border-red-600 focus:bg-white rounded-2xl outline-none transition-all font-bold text-gray-900 pr-32"
                      />
                      <div className="absolute right-2 top-2 bottom-2 flex gap-1">
                        <button
                          type="button"
                          onClick={verifyChannel}
                          disabled={verifyingChannel || !formData.channelId}
                          className="h-full px-4 bg-gray-900 text-white rounded-xl text-[10px] font-black uppercase tracking-widest hover:bg-black transition-all disabled:opacity-50"
                        >
                          {verifyingChannel ? <RefreshCw className="w-3 h-3 animate-spin" /> : 'Vérifier'}
                        </button>
                      </div>
                    </div>
                    {channelInfo && (
                      <motion.div 
                        initial={{ opacity: 0, y: -10 }}
                        animate={{ opacity: 1, y: 0 }}
                        className={cn(
                          "mt-2 p-3 rounded-xl text-[10px] font-bold uppercase tracking-widest flex items-center gap-3",
                          channelInfo.exists ? "bg-green-50 text-green-600" : "bg-red-50 text-red-600"
                        )}
                      >
                        {channelInfo.exists ? (
                          <div className="w-8 h-8 rounded-lg overflow-hidden border border-green-200">
                            {formData.channelAvatar ? (
                              <img 
                                src={formData.channelAvatar} 
                                alt="" 
                                className="w-full h-full object-cover"
                                referrerPolicy="no-referrer"
                              />
                            ) : (
                              <Check className="w-full h-full p-2" />
                            )}
                          </div>
                        ) : (
                          <Plus className="w-3 h-3 rotate-45" />
                        )}
                        <span className="flex-grow">
                          {channelInfo.exists ? `Chaîne trouvée : ${channelInfo.title}` : "Chaîne introuvable"}
                        </span>
                      </motion.div>
                    )}
                    <p className="text-[9px] text-gray-400 font-bold uppercase tracking-widest ml-1">
                      Utilisez l'ID (UC...) ou le handle (@...)
                    </p>
                  </div>

                  {formData.sourceType === 'live' && (
                    <div className="space-y-2">
                      <label className="text-[10px] font-black text-gray-400 uppercase tracking-widest ml-1">ID Vidéo Direct (Optionnel)</label>
                      <input 
                        type="text"
                        value={formData.manualLiveVideoId}
                        onChange={e => setFormData({...formData, manualLiveVideoId: e.target.value})}
                        placeholder="Ex: dQw4w9WgXcQ"
                        className="w-full px-6 py-4 bg-gray-50 border-2 border-transparent focus:border-red-600 focus:bg-white rounded-2xl outline-none transition-all font-bold text-gray-900"
                      />
                      <p className="text-[9px] text-gray-400 font-bold uppercase tracking-widest ml-1">
                        Force l'affichage d'une vidéo spécifique si la détection automatique échoue.
                      </p>
                    </div>
                  )}
                </div>

                <div className="space-y-2">
                  <label className="text-[10px] font-black text-gray-400 uppercase tracking-widest ml-1">Source de diffusion</label>
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    <button 
                      type="button"
                      onClick={() => setFormData({...formData, sourceType: 'live'})}
                      className={cn(
                        "py-5 rounded-2xl font-black uppercase tracking-widest text-xs flex items-center justify-center gap-3 transition-all border-2",
                        formData.sourceType === 'live' ? "border-red-600 bg-red-50 text-red-600 shadow-lg shadow-red-100" : "border-transparent bg-gray-50 text-gray-400 hover:bg-gray-100"
                      )}
                    >
                      <Youtube className="w-5 h-5" />
                      Direct
                    </button>
                    <button 
                      type="button"
                      onClick={() => setFormData({...formData, sourceType: 'upload'})}
                      className={cn(
                        "py-5 rounded-2xl font-black uppercase tracking-widest text-xs flex items-center justify-center gap-3 transition-all border-2",
                        formData.sourceType === 'upload' ? "border-blue-600 bg-blue-50 text-blue-600 shadow-lg shadow-blue-100" : "border-transparent bg-gray-50 text-gray-400 hover:bg-gray-100"
                      )}
                    >
                      <Video className="w-5 h-5" />
                      Vidéo Uploadée
                    </button>
                    <button 
                      type="button"
                      onClick={() => setFormData({...formData, sourceType: 'schedule'})}
                      className={cn(
                        "py-5 rounded-2xl font-black uppercase tracking-widest text-xs flex items-center justify-center gap-3 transition-all border-2",
                        formData.sourceType === 'schedule' ? "border-purple-600 bg-purple-50 text-purple-600 shadow-lg shadow-purple-100" : "border-transparent bg-gray-50 text-gray-400 hover:bg-gray-100"
                      )}
                    >
                      <Calendar className="w-5 h-5" />
                      Programmé
                    </button>
                  </div>
                </div>

                {(formData.sourceType === 'schedule' || formData.sourceType === 'upload') && (
                  <motion.div 
                    initial={{ opacity: 0, height: 0 }}
                    animate={{ opacity: 1, height: 'auto' }}
                    className="space-y-6 pt-4"
                  >
                    <div className="flex items-center justify-between">
                      <h4 className="text-xs font-black text-gray-900 uppercase tracking-widest">
                        {formData.sourceType === 'upload' ? 'Vidéos Uploadées & Programmation' : 'Diffusions Programmées'}
                      </h4>
                      <div className="flex gap-2">
                        {formData.sourceType === 'upload' && (
                          <div className="relative">
                            <input 
                              type="file"
                              accept="video/*"
                              onChange={handleVideoUpload}
                              className="hidden"
                              id="video-upload"
                              disabled={uploadingVideo}
                            />
                            <label 
                              htmlFor="video-upload"
                              className={cn(
                                "flex items-center gap-2 px-4 py-2 bg-blue-600 text-white rounded-xl text-[10px] font-black uppercase tracking-widest hover:bg-blue-700 transition-all cursor-pointer",
                                uploadingVideo && "opacity-50 cursor-not-allowed"
                              )}
                            >
                              {uploadingVideo ? <RefreshCw className="w-3 h-3 animate-spin" /> : <Upload className="w-3 h-3" />}
                              Uploader Vidéo
                            </label>
                          </div>
                        )}
                        <button 
                          type="button"
                          onClick={addBroadcast}
                          className="flex items-center gap-2 px-4 py-2 bg-purple-600 text-white rounded-xl text-[10px] font-black uppercase tracking-widest hover:bg-purple-700 transition-all"
                        >
                          <Plus className="w-3 h-3" /> Ajouter {formData.sourceType === 'upload' ? 'une diffusion' : ''}
                        </button>
                      </div>
                    </div>

                    {formData.sourceType === 'upload' && localVideos.length > 0 && (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        {localVideos.map(video => (
                          <div key={video.id} className="p-4 bg-gray-50 rounded-2xl border border-gray-100 flex items-center justify-between group">
                            <div className="flex items-center gap-3 overflow-hidden">
                              <div className="w-10 h-10 bg-blue-100 text-blue-600 rounded-xl flex items-center justify-center flex-shrink-0">
                                <Video className="w-5 h-5" />
                              </div>
                              <div className="flex flex-col overflow-hidden">
                                <span className="text-[10px] font-black text-gray-900 truncate">{video.name}</span>
                                <span className="text-[8px] font-bold text-gray-400 uppercase">{(video.size / (1024 * 1024)).toFixed(1)} MB</span>
                              </div>
                            </div>
                            <div className="flex items-center gap-2 opacity-0 group-hover:opacity-100 transition-opacity">
                              <button 
                                type="button"
                                onClick={() => {
                                  const now = new Date();
                                  now.setMinutes(now.getMinutes() + 5);
                                  const startTime = now.toISOString().slice(0, 16);
                                  setFormData(prev => ({
                                    ...prev,
                                    scheduledBroadcasts: [
                                      ...(prev.scheduledBroadcasts || []),
                                      {
                                        id: crypto.randomUUID(),
                                        videoId: video.id,
                                        title: video.name,
                                        startTime: startTime,
                                        isLocal: true
                                      }
                                    ]
                                  }));
                                }}
                                className="p-2 bg-purple-100 text-purple-600 rounded-lg hover:bg-purple-200 transition-all"
                                title="Programmer"
                              >
                                <Calendar className="w-3 h-3" />
                              </button>
                              <button 
                                type="button"
                                onClick={() => handleDeleteLocalVideo(video.id)}
                                className="p-2 bg-red-100 text-red-600 rounded-lg hover:bg-red-200 transition-all"
                                title="Supprimer du stockage"
                              >
                                <Trash2 className="w-3 h-3" />
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                    
                    <div className="space-y-4">
                      {(formData.scheduledBroadcasts || []).map((broadcast) => (
                        <div key={broadcast.id} className="p-6 bg-gray-50 rounded-2xl border border-gray-100 relative group/item">
                          <button 
                            type="button"
                            onClick={() => removeBroadcast(broadcast.id)}
                            className="absolute -top-2 -right-2 w-8 h-8 bg-white shadow-lg rounded-full flex items-center justify-center text-red-500 opacity-0 group-hover/item:opacity-100 transition-opacity"
                          >
                            <X className="w-4 h-4" />
                          </button>
                          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                            <div className="space-y-1">
                              <label className="text-[9px] font-black text-gray-400 uppercase tracking-widest">Titre (Optionnel)</label>
                              <input 
                                type="text"
                                value={broadcast.title}
                                onChange={e => updateBroadcast(broadcast.id, { title: e.target.value })}
                                placeholder="Ex: Live Spécial"
                                className="w-full px-4 py-3 bg-white border border-gray-200 rounded-xl outline-none focus:border-purple-600 font-bold text-xs"
                              />
                            </div>
                            <div className="space-y-1">
                              <label className="text-[9px] font-black text-gray-400 uppercase tracking-widest">
                                {broadcast.isLocal ? 'ID Vidéo Locale' : 'ID Vidéo YouTube'}
                              </label>
                              <div className="flex gap-2">
                                <input 
                                  required
                                  type="text"
                                  readOnly={broadcast.isLocal}
                                  value={broadcast.videoId}
                                  onChange={e => !broadcast.isLocal && updateBroadcast(broadcast.id, { videoId: extractVideoId(e.target.value) || '' })}
                                  placeholder={broadcast.isLocal ? "ID Interne" : "Ex: dQw4w9WgXcQ"}
                                  className={cn(
                                    "flex-1 px-4 py-3 bg-white border border-gray-200 rounded-xl outline-none focus:border-purple-600 font-bold text-xs",
                                    broadcast.isLocal && "bg-gray-100 cursor-not-allowed"
                                  )}
                                />
                                {broadcast.isLocal && (
                                  <div className="px-3 bg-blue-100 text-blue-600 rounded-xl flex items-center justify-center text-[8px] font-black uppercase tracking-widest">
                                    Local
                                  </div>
                                )}
                              </div>
                            </div>
                            <div className="space-y-1">
                              <label className="text-[9px] font-black text-gray-400 uppercase tracking-widest">URL Miniature (Optionnel)</label>
                              <input 
                                type="url"
                                value={broadcast.thumbnailUrl || ''}
                                onChange={e => updateBroadcast(broadcast.id, { thumbnailUrl: e.target.value })}
                                placeholder="https://..."
                                className="w-full px-4 py-3 bg-white border border-gray-200 rounded-xl outline-none focus:border-purple-600 font-bold text-xs"
                              />
                            </div>
                            <div className="space-y-1 md:col-span-2">
                              <label className="text-[9px] font-black text-gray-400 uppercase tracking-widest">Description (Optionnel)</label>
                              <textarea 
                                value={broadcast.description || ''}
                                onChange={e => updateBroadcast(broadcast.id, { description: e.target.value })}
                                placeholder="Brève description de la diffusion..."
                                className="w-full px-4 py-3 bg-white border border-gray-200 rounded-xl outline-none focus:border-purple-600 font-bold text-xs h-20 resize-none"
                              />
                            </div>
                            <div className="space-y-1">
                              <label className="text-[9px] font-black text-gray-400 uppercase tracking-widest">Heure de début</label>
                              <input 
                                required
                                type="datetime-local"
                                value={broadcast.startTime}
                                onChange={e => updateBroadcast(broadcast.id, { startTime: e.target.value })}
                                className="w-full px-4 py-3 bg-white border border-gray-200 rounded-xl outline-none focus:border-purple-600 font-bold text-xs"
                              />
                            </div>
                            <div className="space-y-1">
                              <label className="text-[9px] font-black text-gray-400 uppercase tracking-widest">Heure de fin (Optionnel)</label>
                              <input 
                                type="datetime-local"
                                value={broadcast.endTime}
                                onChange={e => updateBroadcast(broadcast.id, { endTime: e.target.value })}
                                className="w-full px-4 py-3 bg-white border border-gray-200 rounded-xl outline-none focus:border-purple-600 font-bold text-xs"
                              />
                            </div>
                          </div>
                        </div>
                      ))}
                      {(formData.scheduledBroadcasts || []).length === 0 && (
                        <div className="py-8 text-center border-2 border-dashed border-gray-200 rounded-2xl">
                          <p className="text-xs font-bold text-gray-400 uppercase tracking-widest">Aucune diffusion programmée</p>
                        </div>
                      )}
                    </div>

                    {/* Timeline View */}
                    {(formData.scheduledBroadcasts || []).length > 0 && (
                      <div className="mt-8 p-6 bg-gray-50 rounded-[2rem] border border-gray-100">
                        <div className="flex items-center gap-3 mb-6">
                          <Calendar className="w-4 h-4 text-purple-600" />
                          <h4 className="text-[10px] font-black text-gray-900 uppercase tracking-widest">Aperçu de la Timeline</h4>
                        </div>
                        <div className="space-y-4">
                          {[...formData.scheduledBroadcasts!]
                            .sort((a, b) => new Date(a.startTime).getTime() - new Date(b.startTime).getTime())
                            .map((b, idx) => {
                              const start = new Date(b.startTime);
                              const end = b.endTime ? new Date(b.endTime) : new Date(start.getTime() + 4 * 60 * 60 * 1000);
                              return (
                                <div key={b.id} className="flex items-start gap-4 relative">
                                  {idx < formData.scheduledBroadcasts!.length - 1 && (
                                    <div className="absolute left-[7px] top-4 bottom-[-16px] w-[2px] bg-gray-200" />
                                  )}
                                  <div className="w-4 h-4 rounded-full bg-purple-600 border-4 border-white shadow-sm z-10 mt-1" />
                                  <div className="flex-1">
                                    <div className="flex items-center justify-between mb-1">
                                      <span className="text-[10px] font-black text-gray-900 uppercase tracking-tight">
                                        {start.toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' })} @ {start.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}
                                      </span>
                                      <span className="text-[9px] font-bold text-gray-400">
                                        Durée: {Math.round((end.getTime() - start.getTime()) / (1000 * 60 * 60))}h
                                      </span>
                                    </div>
                                    <p className="text-xs font-bold text-gray-600 truncate">{b.title || 'Sans titre'}</p>
                                  </div>
                                </div>
                              );
                            })}
                        </div>
                      </div>
                    )}
                  </motion.div>
                )}
              </section>

              <section className="space-y-8 pt-8 border-t border-gray-100">
                <div className="flex items-center gap-4 mb-6">
                  <div className="w-8 h-8 bg-gray-900 text-white rounded-lg flex items-center justify-center text-xs font-black">02</div>
                  <h3 className="text-sm font-black text-gray-900 uppercase tracking-[0.2em]">Apparence & Placeholder</h3>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                  <div className="space-y-2">
                    <label className="text-[10px] font-black text-gray-400 uppercase tracking-widest ml-1">Type de média</label>
                    <div className="flex bg-gray-50 p-1.5 rounded-2xl">
                      <button 
                        type="button"
                        onClick={() => setFormData({...formData, placeholderType: 'image'})}
                        className={cn(
                          "flex-1 py-3 rounded-xl font-black text-[10px] uppercase tracking-widest transition-all",
                          formData.placeholderType === 'image' ? "bg-white shadow-md text-gray-900" : "text-gray-400"
                        )}
                      >
                        Image
                      </button>
                      <button 
                        type="button"
                        onClick={() => setFormData({...formData, placeholderType: 'video'})}
                        className={cn(
                          "flex-1 py-3 rounded-xl font-black text-[10px] uppercase tracking-widest transition-all",
                          formData.placeholderType === 'video' ? "bg-white shadow-md text-gray-900" : "text-gray-400"
                        )}
                      >
                        Vidéo
                      </button>
                    </div>
                  </div>
                  <div className="space-y-2">
                    <label className="text-[10px] font-black text-gray-400 uppercase tracking-widest ml-1">Couleur d'accent</label>
                    <div className="flex gap-3">
                      {['#dc2626', '#2563eb', '#16a34a', '#9333ea', '#ea580c'].map(color => (
                        <button 
                          key={color}
                          type="button"
                          onClick={() => setFormData({...formData, themeColor: color})}
                          className={cn(
                            "w-10 h-10 rounded-xl transition-all border-4",
                            formData.themeColor === color ? "border-white shadow-xl scale-110" : "border-transparent opacity-60 hover:opacity-100"
                          )}
                          style={{ backgroundColor: color }}
                        />
                      ))}
                    </div>
                  </div>
                </div>

                <div className="space-y-4">
                  <label className="text-[10px] font-black text-gray-400 uppercase tracking-widest ml-1">Média provisoire (Placeholder)</label>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    <div className="space-y-2">
                      <label className="text-[9px] font-bold text-gray-400 uppercase tracking-widest">URL Directe</label>
                      <input 
                        type="url"
                        value={formData.placeholderUrl}
                        onChange={e => setFormData({...formData, placeholderUrl: e.target.value, placeholderBase64: ''})}
                        placeholder="https://images.unsplash.com/..."
                        className="w-full px-6 py-4 bg-gray-50 border-2 border-transparent focus:border-red-600 focus:bg-white rounded-2xl outline-none transition-all font-bold text-gray-900"
                      />
                    </div>
                    <div className="space-y-2">
                      <label className="text-[9px] font-bold text-gray-400 uppercase tracking-widest">Téléverser une image</label>
                      <div className="relative">
                        <input 
                          type="file"
                          accept="image/*"
                          onChange={handleImageUpload}
                          className="hidden"
                          id="placeholder-upload"
                        />
                        <label 
                          htmlFor="placeholder-upload"
                          className="w-full px-6 py-4 bg-gray-50 border-2 border-dashed border-gray-200 hover:border-red-600 hover:bg-white rounded-2xl transition-all font-bold text-gray-400 flex items-center justify-center gap-3 cursor-pointer"
                        >
                          <Upload className="w-5 h-5" />
                          {formData.placeholderBase64 ? 'Image sélectionnée' : 'Choisir un fichier'}
                        </label>
                      </div>
                    </div>
                  </div>
                  {formData.placeholderBase64 && (
                    <div className="relative w-full aspect-video rounded-2xl overflow-hidden border-4 border-white shadow-lg">
                      <img src={formData.placeholderBase64} alt="Preview" className="w-full h-full object-cover" />
                      <button 
                        type="button"
                        onClick={() => setFormData({...formData, placeholderBase64: ''})}
                        className="absolute top-2 right-2 p-2 bg-red-600 text-white rounded-lg shadow-lg"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  )}
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                  <div className="space-y-2">
                    <label className="text-[10px] font-black text-gray-400 uppercase tracking-widest ml-1">Texte d'attente</label>
                    <input 
                      type="text"
                      value={formData.customLiveText}
                      onChange={e => setFormData({...formData, customLiveText: e.target.value})}
                      placeholder="Ex: On arrive bientôt !"
                      className="w-full px-6 py-4 bg-gray-50 border-2 border-transparent focus:border-red-600 focus:bg-white rounded-2xl outline-none transition-all font-bold text-gray-900"
                    />
                  </div>
                  <div className="space-y-2">
                    <label className="text-[10px] font-black text-gray-400 uppercase tracking-widest ml-1">Langue du Widget</label>
                    <div className="flex bg-gray-50 p-1.5 rounded-2xl">
                      <button 
                        type="button"
                        onClick={() => setFormData({...formData, language: 'fr'})}
                        className={cn(
                          "flex-1 py-3 rounded-xl font-black text-[10px] uppercase tracking-widest transition-all",
                          formData.language === 'fr' ? "bg-white shadow-md text-gray-900" : "text-gray-400"
                        )}
                      >
                        Français
                      </button>
                      <button 
                        type="button"
                        onClick={() => setFormData({...formData, language: 'en'})}
                        className={cn(
                          "flex-1 py-3 rounded-xl font-black text-[10px] uppercase tracking-widest transition-all",
                          formData.language === 'en' ? "bg-white shadow-md text-gray-900" : "text-gray-400"
                        )}
                      >
                        English
                      </button>
                    </div>
                  </div>
                </div>
              </section>

              <section className="space-y-8 pt-8 border-t border-gray-100">
                <div className="flex items-center gap-4 mb-6">
                  <div className="w-8 h-8 bg-gray-900 text-white rounded-lg flex items-center justify-center text-xs font-black">03</div>
                  <h3 className="text-sm font-black text-gray-900 uppercase tracking-[0.2em]">Personnalisation Avancée</h3>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                  <div className="space-y-2">
                    <label className="text-[10px] font-black text-gray-400 uppercase tracking-widest ml-1">Style d'animation</label>
                    <div className="flex bg-gray-50 p-1.5 rounded-2xl">
                      {['none', 'pulse', 'glow'].map(style => (
                        <button 
                          key={style}
                          type="button"
                          onClick={() => setFormData({...formData, animationStyle: style as any})}
                          className={cn(
                            "flex-1 py-3 rounded-xl font-black text-[10px] uppercase tracking-widest transition-all",
                            formData.animationStyle === style ? "bg-white shadow-md text-gray-900" : "text-gray-400"
                          )}
                        >
                          {style}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="space-y-2">
                    <label className="text-[10px] font-black text-gray-400 uppercase tracking-widest ml-1">Options d'affichage</label>
            <div className="grid grid-cols-1 gap-4">
              <div className="space-y-4 pt-4 border-t border-gray-100">
                <div className="flex items-center justify-between">
                  <label className="text-[10px] font-black text-gray-400 uppercase tracking-widest ml-1">Badge "EN DIRECT"</label>
                  <button 
                    type="button"
                    onClick={() => setFormData({...formData, showLiveBadge: !formData.showLiveBadge})}
                    className={cn(
                      "w-10 h-6 rounded-full relative transition-all",
                      formData.showLiveBadge ? "bg-red-600" : "bg-gray-200"
                    )}
                  >
                    <div className={cn(
                      "absolute top-1 w-4 h-4 bg-white rounded-full transition-all",
                      formData.showLiveBadge ? "right-1" : "left-1"
                    )} />
                  </button>
                </div>
                
                {formData.showLiveBadge && (
                  <div className="space-y-2">
                    <label className="text-[10px] font-black text-gray-400 uppercase tracking-widest ml-1">Texte du badge</label>
                    <input 
                      type="text"
                      value={formData.customLiveText}
                      onChange={e => setFormData({...formData, customLiveText: e.target.value})}
                      placeholder="Ex: EN DIRECT, LIVE, STREAMING..."
                      className="w-full px-6 py-4 bg-gray-50 border-2 border-transparent focus:border-red-600 focus:bg-white rounded-2xl outline-none transition-all font-bold text-gray-900"
                    />
                  </div>
                )}
              </div>

              <button 
                type="button"
                onClick={() => setFormData({...formData, showViewCount: !formData.showViewCount})}
                className={cn(
                  "w-full py-4 px-6 rounded-2xl font-black uppercase tracking-widest text-[10px] flex items-center justify-between transition-all border-2",
                  formData.showViewCount ? "border-red-600 bg-red-50 text-red-600 shadow-lg shadow-red-100" : "border-transparent bg-gray-50 text-gray-400 hover:bg-gray-100"
                )}
              >
                Afficher le nombre de spectateurs
                <div className={cn(
                  "w-10 h-6 rounded-full relative transition-all",
                  formData.showViewCount ? "bg-red-600" : "bg-gray-200"
                )}>
                  <div className={cn(
                    "absolute top-1 w-4 h-4 bg-white rounded-full transition-all",
                    formData.showViewCount ? "right-1" : "left-1"
                  )} />
                </div>
              </button>
              <button 
                type="button"
                onClick={() => setFormData({...formData, showChat: !formData.showChat})}
                className={cn(
                  "w-full py-4 px-6 rounded-2xl font-black uppercase tracking-widest text-[10px] flex items-center justify-between transition-all border-2",
                  formData.showChat ? "border-red-600 bg-red-50 text-red-600 shadow-lg shadow-red-100" : "border-transparent bg-gray-50 text-gray-400 hover:bg-gray-100"
                )}
              >
                Intégrer le Chat YouTube
                <div className={cn(
                  "w-10 h-6 rounded-full relative transition-all",
                  formData.showChat ? "bg-red-600" : "bg-gray-200"
                )}>
                  <div className={cn(
                    "absolute top-1 w-4 h-4 bg-white rounded-full transition-all",
                    formData.showChat ? "right-1" : "left-1"
                  )} />
                </div>
              </button>
              <button 
                type="button"
                onClick={() => setFormData({...formData, showChannelName: !formData.showChannelName})}
                className={cn(
                  "w-full py-4 px-6 rounded-2xl font-black uppercase tracking-widest text-[10px] flex items-center justify-between transition-all border-2",
                  formData.showChannelName ? "border-red-600 bg-red-50 text-red-600 shadow-lg shadow-red-100" : "border-transparent bg-gray-50 text-gray-400 hover:bg-gray-100"
                )}
              >
                Afficher le nom de la chaîne
                <div className={cn(
                  "w-10 h-6 rounded-full relative transition-all",
                  formData.showChannelName ? "bg-red-600" : "bg-gray-200"
                )}>
                  <div className={cn(
                    "absolute top-1 w-4 h-4 bg-white rounded-full transition-all",
                    formData.showChannelName ? "right-1" : "left-1"
                  )} />
                </div>
              </button>
              {(formData.sourceType === 'upload' || formData.sourceType === 'schedule') && (
                <button 
                  type="button"
                  onClick={() => setFormData({...formData, loopUploadedVideos: !formData.loopUploadedVideos})}
                  className={cn(
                    "w-full py-4 px-6 rounded-2xl font-black uppercase tracking-widest text-[10px] flex items-center justify-between transition-all border-2",
                    formData.loopUploadedVideos ? "border-red-600 bg-red-50 text-red-600 shadow-lg shadow-red-100" : "border-transparent bg-gray-50 text-gray-400 hover:bg-gray-100"
                  )}
                >
                  Boucler les vidéos uploadées
                  <div className={cn(
                    "w-10 h-6 rounded-full relative transition-all",
                    formData.loopUploadedVideos ? "bg-red-600" : "bg-gray-200"
                  )}>
                    <div className={cn(
                      "absolute top-1 w-4 h-4 bg-white rounded-full transition-all",
                      formData.loopUploadedVideos ? "right-1" : "left-1"
                    )} />
                  </div>
                </button>
              )}
            </div>
                  </div>
                  <div className="space-y-2">
                    <label className="text-[10px] font-black text-gray-400 uppercase tracking-widest ml-1">Arrondi des coins</label>
                    <select 
                      value={formData.borderRadius}
                      onChange={e => setFormData({...formData, borderRadius: e.target.value})}
                      className="w-full px-6 py-4 bg-gray-50 border-2 border-transparent focus:border-red-600 focus:bg-white rounded-2xl outline-none transition-all font-bold text-gray-900 appearance-none"
                    >
                      <option value="0px">Carré</option>
                      <option value="0.75rem">Léger (12px)</option>
                      <option value="1.5rem">Standard (24px)</option>
                      <option value="3rem">Prononcé (48px)</option>
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                  <div className="space-y-2">
                    <label className="text-[10px] font-black text-gray-400 uppercase tracking-widest ml-1">Police de caractères</label>
                    <select 
                      value={formData.fontFamily}
                      onChange={e => setFormData({...formData, fontFamily: e.target.value})}
                      className="w-full px-6 py-4 bg-gray-50 border-2 border-transparent focus:border-red-600 focus:bg-white rounded-2xl outline-none transition-all font-bold text-gray-900 appearance-none"
                    >
                      <option value="Inter, sans-serif">Inter (Moderne)</option>
                      <option value="'Space Grotesk', sans-serif">Space Grotesk (Tech)</option>
                      <option value="'JetBrains Mono', monospace">JetBrains Mono (Code)</option>
                      <option value="Georgia, serif">Georgia (Classique)</option>
                    </select>
                  </div>
                  <div className="space-y-2">
                    <label className="text-[10px] font-black text-gray-400 uppercase tracking-widest ml-1">Auto-Actualisation</label>
                    <div className="flex gap-3">
                      <button 
                        type="button"
                        onClick={() => setFormData({...formData, autoRefresh: !formData.autoRefresh})}
                        className={cn(
                          "flex-1 py-4 rounded-2xl font-black uppercase tracking-widest text-[10px] flex items-center justify-center gap-3 transition-all border-2",
                          formData.autoRefresh ? "border-red-600 bg-red-50 text-red-600 shadow-lg" : "border-gray-200 bg-white text-gray-400"
                        )}
                      >
                        {formData.autoRefresh ? <Check className="w-4 h-4" /> : <RefreshCw className="w-4 h-4" />}
                        {formData.autoRefresh ? 'Activé' : 'Désactivé'}
                      </button>
                      {formData.autoRefresh && (
                        <select 
                          value={formData.refreshInterval}
                          onChange={e => setFormData({...formData, refreshInterval: parseInt(e.target.value)})}
                          className="w-24 px-4 py-4 bg-gray-50 border-2 border-transparent focus:border-red-600 focus:bg-white rounded-2xl outline-none transition-all font-bold text-gray-900 appearance-none text-center"
                        >
                          <option value="1">1m</option>
                          <option value="5">5m</option>
                          <option value="15">15m</option>
                          <option value="30">30m</option>
                        </select>
                      )}
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                  <div className="space-y-2">
                    <label className="text-[10px] font-black text-gray-400 uppercase tracking-widest ml-1">Afficher le nom de la chaîne</label>
                    <button 
                      type="button"
                      onClick={() => setFormData({...formData, showChannelName: !formData.showChannelName})}
                      className={cn(
                        "w-full py-4 rounded-2xl font-black uppercase tracking-widest text-[10px] flex items-center justify-center gap-3 transition-all border-2",
                        formData.showChannelName ? "border-gray-900 bg-gray-900 text-white shadow-lg" : "border-gray-200 bg-white text-gray-400"
                      )}
                    >
                      {formData.showChannelName ? <Check className="w-4 h-4" /> : <div className="w-4 h-4" />}
                      {formData.showChannelName ? 'Activé' : 'Désactivé'}
                    </button>
                  </div>
                  <div className="space-y-2">
                    <label className="text-[10px] font-black text-gray-400 uppercase tracking-widest ml-1">Afficher le Chat YouTube</label>
                    <button 
                      type="button"
                      onClick={() => setFormData({...formData, showChat: !formData.showChat})}
                      className={cn(
                        "w-full py-4 rounded-2xl font-black uppercase tracking-widest text-[10px] flex items-center justify-center gap-3 transition-all border-2",
                        formData.showChat ? "border-red-600 bg-red-600 text-white shadow-lg" : "border-gray-200 bg-white text-gray-400"
                      )}
                    >
                      {formData.showChat ? <Check className="w-4 h-4" /> : <MessageSquare className="w-4 h-4" />}
                      {formData.showChat ? 'Activé' : 'Désactivé'}
                    </button>
                  </div>
                </div>

                <div className="space-y-2">
                  <label className="text-[10px] font-black text-gray-400 uppercase tracking-widest ml-1">CSS Personnalisé (Avancé)</label>
                  <textarea 
                    value={formData.customCss}
                    onChange={e => setFormData({...formData, customCss: e.target.value})}
                    placeholder=".widget-container { border: 2px solid gold; }"
                    className="w-full px-6 py-4 bg-gray-50 border-2 border-transparent focus:border-red-600 focus:bg-white rounded-2xl outline-none transition-all font-mono text-xs h-32 resize-none"
                  />
                </div>
              </section>

              <div className="pt-12 flex items-center justify-between border-t border-gray-100">
                <button 
                  type="button"
                  onClick={() => navigate('/')}
                  className="text-gray-400 font-black uppercase tracking-widest text-xs hover:text-gray-900 transition-all"
                >
                  Annuler
                </button>
                <button 
                  type="submit"
                  disabled={saving}
                  className="px-12 py-5 bg-gray-900 text-white rounded-[1.5rem] font-black uppercase tracking-[0.2em] text-xs hover:bg-black transition-all shadow-2xl shadow-gray-400 disabled:opacity-50 flex items-center gap-3"
                >
                  {saving ? 'Synchronisation...' : id ? 'Mettre à jour' : 'Finaliser le Widget'}
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </form>
          </div>
        </div>

        {/* Preview Sticky */}
        <div className="lg:col-span-5">
          <div className="sticky top-32 space-y-8">
            <div className="flex items-center justify-between mb-6">
              <div className="flex items-center gap-3">
                <div className="w-2 h-2 bg-red-600 rounded-full animate-pulse" />
                <h3 className="text-xs font-black text-gray-900 uppercase tracking-[0.3em]">Aperçu Fonctionnel</h3>
              </div>
              <div className="flex bg-gray-100 p-1 rounded-xl">
                {(['auto', 'live', 'offline', 'countdown'] as const).map((state) => (
                  <button 
                    key={state}
                    onClick={() => setPreviewState(state)}
                    className={cn(
                      "px-3 py-1.5 rounded-lg text-[8px] font-black uppercase tracking-widest transition-all",
                      previewState === state ? "bg-white shadow-sm text-gray-900" : "text-gray-400"
                    )}
                  >
                    {state}
                  </button>
                ))}
              </div>
            </div>

            <div className="bg-gray-900 rounded-[3rem] p-4 shadow-2xl shadow-gray-400/50 border-8 border-gray-800 overflow-hidden aspect-video relative group">
              <div className="w-full h-full rounded-[2rem] overflow-hidden relative">
                <WidgetEmbed 
                  previewData={formData} 
                  forceState={previewState !== 'auto' ? previewState : undefined} 
                />
              </div>
            </div>

            <div className="bg-white rounded-[2.5rem] p-8 border border-gray-100 shadow-xl">
              <div className="flex items-center gap-4 mb-6">
                <div className="w-10 h-10 bg-blue-50 text-blue-600 rounded-xl flex items-center justify-center">
                  <Code className="w-5 h-5" />
                </div>
                <div>
                  <h4 className="text-sm font-black text-gray-900 uppercase tracking-widest">Code d'intégration</h4>
                  <p className="text-[10px] text-gray-400 font-bold uppercase tracking-widest">Copiez ce code sur votre site</p>
                </div>
              </div>
              
              <div className="bg-gray-50 p-6 rounded-2xl font-mono text-[10px] text-gray-500 break-all border border-gray-100 relative group">
                <code>
                  {`<iframe src="${window.location.origin}/widget/${id || 'ID_TEMPORAIRE'}" width="100%" height="800" frameborder="0" allowfullscreen></iframe>`}
                </code>
                <button 
                  onClick={() => {
                    const code = `<iframe src="${window.location.origin}/widget/${id || 'ID_TEMPORAIRE'}" width="100%" height="800" frameborder="0" allowfullscreen></iframe>`;
                    navigator.clipboard.writeText(code);
                    alert("Code copié !");
                  }}
                  className="absolute top-4 right-4 p-2 bg-white shadow-md rounded-lg opacity-0 group-hover:opacity-100 transition-opacity hover:text-blue-600"
                >
                  <Copy className="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

const WidgetEmbed = ({ previewData, forceState }: { previewData?: Omit<Widget, 'id' | 'userId' | 'createdAt'>, forceState?: 'live' | 'offline' | 'countdown' }) => {
  const { id } = useParams();
  const [widget, setWidget] = useState<Widget | Omit<Widget, 'id' | 'userId' | 'createdAt'> | null>(previewData || null);
  const [isLive, setIsLive] = useState(false);
  const [liveVideoId, setLiveVideoId] = useState<string | null>(null);
  const [liveThumbnail, setLiveThumbnail] = useState<string | null>(null);
  const [viewCount, setViewCount] = useState<string | null>(null);
  const [loading, setLoading] = useState(!previewData);
  const [checkingLive, setCheckingLive] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lastChecked, setLastChecked] = useState<Date | null>(null);
  const [localVideoUrl, setLocalVideoUrl] = useState<string | null>(null);
  const [isVisible, setIsVisible] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  const [isFloating, setIsFloating] = useState(false);
  const [isExpanded, setIsExpanded] = useState(false);
  const [isMuted, setIsMuted] = useState(true);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get('mode') === 'floating') {
      setIsFloating(true);
    }
  }, []);

  const [countdown, setCountdown] = useState<string | null>(null);
  const [nextBroadcast, setNextBroadcast] = useState<ScheduledBroadcast | null>(null);

  const themeColor = widget?.themeColor || '#dc2626';
  const borderRadius = widget?.borderRadius || '1.5rem';
  const fontFamily = widget?.fontFamily || 'Inter, sans-serif';
  const liveText = widget?.customLiveText || (widget?.language === 'en' ? 'Live Soon' : 'Bientôt en direct');
  const liveBadgeText = widget?.language === 'en' ? 'LIVE' : 'EN DIRECT';
  const verifiedText = widget?.language === 'en' ? 'Verified at' : 'Vérifié à';
  const retryText = widget?.language === 'en' ? 'Retry' : 'Réessayer';
  const notConfiguredText = widget?.language === 'en' ? 'Widget not configured' : 'Widget non configuré';
  const checkSettingsText = widget?.language === 'en' ? 'Please check your settings in the dashboard.' : 'Veuillez vérifier vos paramètres dans le tableau de bord.';
  const refreshText = widget?.language === 'en' ? 'Refresh status' : 'Rafraîchir le statut';

  useEffect(() => {
    if (!widget?.scheduledBroadcasts?.length) {
      setCountdown(null);
      setNextBroadcast(null);
      return;
    }

    const updateCountdown = () => {
      const now = new Date();
      const upcoming = [...widget.scheduledBroadcasts!]
        .filter(b => new Date(b.startTime) > now)
        .sort((a, b) => new Date(a.startTime).getTime() - new Date(b.startTime).getTime());

      if (upcoming.length > 0) {
        const next = upcoming[0];
        setNextBroadcast(next);
        const diff = new Date(next.startTime).getTime() - now.getTime();
        
        const hours = Math.floor(diff / (1000 * 60 * 60));
        const minutes = Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60));
        const seconds = Math.floor((diff % (1000 * 60)) / 1000);

        setCountdown(`${hours.toString().padStart(2, '0')}:${minutes.toString().padStart(2, '0')}:${seconds.toString().padStart(2, '0')}`);
      } else {
        setCountdown(null);
        setNextBroadcast(null);
      }
    };

    updateCountdown();
    const timer = setInterval(updateCountdown, 1000);
    return () => clearInterval(timer);
  }, [widget?.scheduledBroadcasts]);

  useEffect(() => {
    return () => {
      if (localVideoUrl) {
        URL.revokeObjectURL(localVideoUrl);
      }
    };
  }, [localVideoUrl]);

  useEffect(() => {
    const observer = new IntersectionObserver(
      ([entry]) => setIsVisible(entry.isIntersecting),
      { threshold: 0 }
    );
    if (containerRef.current) observer.observe(containerRef.current);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (forceState === 'live') {
      setIsLive(true);
      setLiveVideoId('dQw4w9WgXcQ'); // Rickroll as placeholder live
      setCountdown(null);
    } else if (forceState === 'offline') {
      setIsLive(false);
      setLiveVideoId(null);
      setCountdown(null);
    } else if (forceState === 'countdown') {
      setIsLive(false);
      setLiveVideoId(null);
      setCountdown('00:45:12');
      setNextBroadcast({
        id: 'preview',
        title: 'Diffusion de Test',
        description: 'Ceci est un aperçu du mode compte à rebours.',
        startTime: new Date(Date.now() + 45 * 60 * 1000).toISOString(),
        videoId: 'dQw4w9WgXcQ'
      });
    }
  }, [forceState]);

  useEffect(() => {
    if (previewData) {
      setWidget(previewData);
      setLoading(false);
      return;
    }
    if (!id) return;
    const unsubscribe = onSnapshot(doc(db, 'widgets', id), (docSnap) => {
      if (docSnap.exists()) {
        setWidget({ id: docSnap.id, ...docSnap.data() } as Widget);
      } else {
        setError("Widget introuvable.");
      }
      setLoading(false);
    }, (err) => {
      console.error("Firestore error:", err);
      setError("Erreur de connexion à la base de données.");
      setLoading(false);
    });
    return unsubscribe;
  }, [id, previewData]);

  const checkLiveStatus = async (force = false) => {
    if (!widget?.channelId || checkingLive) return;

    // 1. Check Scheduled Broadcasts first
    if ((widget.sourceType === 'schedule' || widget.sourceType === 'upload') && widget.scheduledBroadcasts?.length) {
      const now = new Date();
      // Sort by start time to find the most relevant one
      const sortedBroadcasts = [...widget.scheduledBroadcasts].sort((a, b) => 
        new Date(a.startTime).getTime() - new Date(b.startTime).getTime()
      );

      const activeBroadcast = sortedBroadcasts.find(b => {
        const start = new Date(b.startTime);
        const end = b.endTime ? new Date(b.endTime) : new Date(start.getTime() + 4 * 60 * 60 * 1000); // Default 4h
        return now >= start && now <= end;
      });

      if (activeBroadcast) {
        setIsLive(true);
        setLiveVideoId(activeBroadcast.videoId);
        
        if (activeBroadcast.isLocal) {
          if (activeBroadcast.serverUrl) {
            // Use server URL directly
            if (localVideoUrl && localVideoUrl.startsWith('blob:')) URL.revokeObjectURL(localVideoUrl);
            setLocalVideoUrl(activeBroadcast.serverUrl);
          } else {
            // Fallback to IndexedDB
            try {
              const video = await getVideo(activeBroadcast.videoId);
              if (video) {
                // Cleanup old URL if exists
                if (localVideoUrl && localVideoUrl.startsWith('blob:')) URL.revokeObjectURL(localVideoUrl);
                const url = URL.createObjectURL(video.blob);
                setLocalVideoUrl(url);
              }
            } catch (err) {
              console.error("Failed to load local video:", err);
            }
          }
        } else {
          if (localVideoUrl) {
            URL.revokeObjectURL(localVideoUrl);
            setLocalVideoUrl(null);
          }
        }
        
        setLastChecked(new Date());
        setCheckingLive(false);
        return;
      } else {
        // No active broadcast, reset local video
        if (localVideoUrl) {
          URL.revokeObjectURL(localVideoUrl);
          setLocalVideoUrl(null);
        }
      }
    }

    // 2. Check Cache
    const cached = statusCache.get(widget.channelId);
    if (!force && cached && (Date.now() - cached.timestamp < CACHE_DURATION)) {
      setIsLive(cached.isLive);
      setViewCount(cached.viewCount || null);
      if (cached.videoId) {
        setLiveVideoId(cached.videoId);
        setLastChecked(new Date(cached.timestamp));
        setCheckingLive(false);
        return;
      }
    }

    setCheckingLive(true);
    setError(null);
    try {
      const result = await checkYouTubeStatusFree(widget.channelId, widget.manualLiveVideoId);
      
      if (result.error) {
        setError(result.error);
      } else {
        const cleanVideoId = widget?.manualLiveVideoId || extractVideoId(result.videoId);
        setIsLive(result.isLive);
        setLiveVideoId(cleanVideoId);
        setLiveThumbnail(result.thumbnailUrl || null);
        setViewCount(result.viewCount || null);
        setLastChecked(new Date());
        statusCache.set(widget.channelId, { 
          isLive: result.isLive, 
          videoId: cleanVideoId, 
          viewCount: result.viewCount || undefined,
          timestamp: Date.now() 
        });
        saveCache();
      }
    } catch (err: any) {
      console.error("Live check failed:", err);
      setError(err instanceof Error ? err.message : "Impossible de vérifier le statut du live.");
    } finally {
      setCheckingLive(false);
    }
  };

  useEffect(() => {
    if (!widget?.channelId || !isVisible) return;

    let timeoutId: NodeJS.Timeout;

    // Initial check with small delay
    timeoutId = setTimeout(() => checkLiveStatus(), 500);

    // Check more frequently if we are live or have a schedule to ensure timely state changes
    const intervalTime = (widget?.autoRefresh || isLive || widget?.sourceType === 'schedule') 
      ? (widget?.refreshInterval || 1) * 60 * 1000 
      : CACHE_DURATION;

    const interval = setInterval(() => checkLiveStatus(), intervalTime);
    return () => {
      if (timeoutId) clearTimeout(timeoutId);
      clearInterval(interval);
    };
  }, [widget?.channelId, widget?.sourceType, isVisible, widget?.autoRefresh, widget?.refreshInterval]);

  if (loading) return (
    <div className="w-full h-full bg-[#0a0a0a] flex flex-col items-center justify-center gap-4">
      <div className="w-16 h-16 border-4 border-red-600/20 border-t-red-600 rounded-full animate-spin" />
      <span className="text-white/40 font-bold uppercase tracking-[0.3em] text-[10px]">Initialisation...</span>
    </div>
  );

  if (isFloating) {
    const videoSrc = localVideoUrl || (isLive && liveVideoId ? 
      `https://www.youtube.com/embed/${liveVideoId}?autoplay=1&mute=${isMuted ? 1 : 0}&rel=0&modestbranding=1&showinfo=0${widget.showChat ? '&enablejsapi=1' : ''}` : 
      null);

    return (
      <div className={cn(
        "fixed z-[9999] transition-all duration-500 ease-in-out",
        isExpanded ? "bottom-4 right-4 w-[350px] h-[200px] md:w-[450px] md:h-[250px]" : "bottom-4 right-4 w-16 h-16"
      )}>
        <motion.div 
          layout
          className="w-full h-full bg-gray-900 rounded-2xl shadow-2xl overflow-hidden border border-white/10 relative"
        >
          {isExpanded ? (
            <div className="w-full h-full relative">
              <button 
                onClick={() => setIsExpanded(false)}
                className="absolute top-2 right-2 z-10 p-1 bg-black/50 text-white rounded-lg hover:bg-black/80 transition-all"
              >
                <X className="w-4 h-4" />
              </button>
              <button 
                onClick={() => setIsMuted(!isMuted)}
                className={cn(
                  "absolute bottom-2 right-2 z-10 p-2 rounded-lg backdrop-blur-md transition-all border border-white/10",
                  isMuted ? "bg-red-600 text-white" : "bg-black/50 text-white hover:bg-black/80"
                )}
              >
                {isMuted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
              </button>
              <div className="w-full h-full">
                {localVideoUrl ? (
                  <video 
                    src={localVideoUrl}
                    autoPlay
                    muted={isMuted}
                    playsInline
                    loop={widget?.loopUploadedVideos}
                    className="w-full h-full object-contain bg-black"
                  />
                ) : videoSrc ? (
                  <iframe 
                    src={videoSrc}
                    className="w-full h-full border-0"
                    allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                    allowFullScreen
                  ></iframe>
                ) : (
                  <div className="w-full h-full flex items-center justify-center bg-black">
                    <p className="text-white/40 text-[10px] font-black uppercase tracking-widest">Hors Ligne</p>
                  </div>
                )}
              </div>
            </div>
          ) : (
            <button 
              onClick={() => setIsExpanded(true)}
              className="w-full h-full flex items-center justify-center group"
            >
              <div className={cn(
                "w-3 h-3 rounded-full animate-pulse",
                isLive ? "bg-red-600" : "bg-gray-600"
              )} />
              <div className="absolute inset-0 bg-red-600/20 opacity-0 group-hover:opacity-100 transition-opacity" />
              {isLive && (
                <div className="absolute -top-1 -right-1 px-2 py-0.5 bg-red-600 text-white text-[8px] font-black rounded-full uppercase tracking-tighter">
                  LIVE
                </div>
              )}
            </button>
          )}
        </motion.div>
      </div>
    );
  }

  if (error || !widget) return (
    <div className="w-full h-full bg-gray-900 text-white flex flex-col items-center justify-center p-8 text-center">
      <div className="w-16 h-16 bg-red-600/10 rounded-2xl flex items-center justify-center mb-4">
        <Youtube className="text-red-600 w-8 h-8" />
      </div>
      <h2 className="text-xl font-black mb-2">{error || notConfiguredText}</h2>
      <p className="text-white/40 text-sm mb-6">{checkSettingsText}</p>
      <button 
        onClick={() => checkLiveStatus(true)}
        className="px-6 py-3 bg-white/10 hover:bg-white/20 rounded-xl font-black uppercase tracking-widest text-[10px] transition-all"
      >
        {retryText}
      </button>
    </div>
  );

  const containerStyle = {
    fontFamily,
    borderRadius,
  };

  const videoSrc = localVideoUrl || (isLive ? 
    (widget?.manualLiveVideoId || liveVideoId ? 
      `https://www.youtube-nocookie.com/embed/${widget?.manualLiveVideoId || liveVideoId}?autoplay=1&mute=${isMuted ? 1 : 0}&rel=0&modestbranding=1&showinfo=0${widget?.showChat ? '&enablejsapi=1' : ''}` :
      `https://www.youtube-nocookie.com/embed/live_stream?channel=${widget?.canonicalChannelId || widget?.channelId}&autoplay=1&mute=${isMuted ? 1 : 0}&rel=0&modestbranding=1&showinfo=0${widget?.showChat ? '&enablejsapi=1' : ''}`
    ) : null);

  return (
    <div 
      ref={containerRef} 
      className={cn(
        "w-full h-full bg-black overflow-hidden relative group widget-container",
        widget?.animationStyle === 'glow' && isLive && "shadow-[inset_0_0_50px_rgba(220,38,38,0.2)]"
      )}
      style={containerStyle}
    >
      {widget?.customCss && <style>{widget.customCss}</style>}
      
      {videoSrc ? (
        <div className={cn("w-full h-full flex", widget?.showChat && "flex-col md:flex-row")}>
          <div className={cn("relative", widget?.showChat ? "w-full md:w-2/3 h-2/3 md:h-full" : "w-full h-full")}>
            {localVideoUrl ? (
              <video 
                src={localVideoUrl}
                autoPlay
                muted={isMuted}
                playsInline
                loop={widget?.loopUploadedVideos}
                className="w-full h-full object-contain bg-black"
                onEnded={() => {
                  if (!widget?.loopUploadedVideos) {
                    checkLiveStatus(true);
                  }
                }}
              />
            ) : (
              <iframe 
                src={videoSrc}
                className="w-full h-full border-0"
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                allowFullScreen
              ></iframe>
            )}
          </div>
          
          {widget?.showChat && !localVideoUrl && (
            <div className="w-full md:w-1/3 h-1/3 md:h-full bg-gray-900 border-l border-white/10">
              <iframe 
                src={`https://www.youtube.com/live_chat?v=${liveVideoId}&embed_domain=${window.location.hostname}`}
                className="w-full h-full border-0"
              ></iframe>
            </div>
          )}
          
          {/* Overlay Info */}
          <div className="absolute top-0 left-0 right-0 p-6 pointer-events-none bg-gradient-to-b from-black/80 to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-500">
            <div className="flex items-center justify-between pointer-events-auto">
              <div className="flex items-center gap-4">
                <div 
                  className={cn("w-10 h-10 rounded-xl flex items-center justify-center shadow-2xl overflow-hidden", widget?.animationStyle === 'pulse' && isLive && "animate-pulse")}
                  style={{ backgroundColor: themeColor }}
                >
                  {widget?.channelAvatar ? (
                    <img 
                      src={widget.channelAvatar} 
                      alt="" 
                      className="w-full h-full object-cover"
                      referrerPolicy="no-referrer"
                    />
                  ) : (
                    <Youtube className="text-white w-6 h-6" />
                  )}
                </div>
                <div className="flex flex-col">
                  <span className="text-white font-black text-base tracking-tight leading-none mb-1">{widget?.name}</span>
                  {widget?.showChannelName && (
                    <span className="text-white/60 text-[10px] font-bold uppercase tracking-[0.2em]">
                      {widget?.channelTitle || `ID: ${widget?.channelId}`}
                    </span>
                  )}
                </div>
              </div>
              
              <div className="flex items-center gap-3">
                {lastChecked && (
                  <span className="text-[9px] font-bold text-white/40 uppercase tracking-widest hidden sm:block">
                    {verifiedText} {lastChecked.toLocaleTimeString()}
                  </span>
                )}
                <button 
                  onClick={(e) => { e.stopPropagation(); checkLiveStatus(true); }}
                  disabled={checkingLive}
                  className="p-3 bg-white/10 hover:bg-white/20 text-white rounded-xl backdrop-blur-md transition-all disabled:opacity-50"
                  title={refreshText}
                >
                  <RefreshCw className={cn("w-4 h-4 transition-transform", checkingLive && "animate-spin")} />
                </button>
              </div>
            </div>
          </div>

          {/* Persistent Mute Toggle */}
          <div className="absolute bottom-6 right-6 z-30">
            <button 
              onClick={(e) => { e.stopPropagation(); setIsMuted(!isMuted); }}
              className={cn(
                "p-4 rounded-2xl backdrop-blur-xl transition-all shadow-2xl border border-white/10",
                isMuted ? "bg-red-600 text-white animate-bounce" : "bg-white/10 hover:bg-white/20 text-white opacity-0 group-hover:opacity-100"
              )}
              title={isMuted ? (widget?.language === 'en' ? 'Unmute' : 'Activer le son') : (widget?.language === 'en' ? 'Mute' : 'Couper le son')}
            >
              {isMuted ? <VolumeX className="w-6 h-6" /> : <Volume2 className="w-6 h-6" />}
            </button>
          </div>
        </div>
      ) : (
        <div className="relative w-full h-full">
          {/* Refresh Button for Placeholder */}
          <div className="absolute top-6 right-6 z-20 flex items-center gap-3">
            {lastChecked && (
              <span className="text-[9px] font-bold text-white/40 uppercase tracking-widest hidden sm:block">
                {verifiedText} {lastChecked.toLocaleTimeString()}
              </span>
            )}
            <button 
              onClick={(e) => { e.stopPropagation(); checkLiveStatus(true); }}
              disabled={checkingLive}
              className="p-3 bg-white/10 hover:bg-white/20 text-white rounded-xl backdrop-blur-md transition-all disabled:opacity-50"
              title={refreshText}
            >
              <RefreshCw className={cn("w-4 h-4 transition-transform", checkingLive && "animate-spin")} />
            </button>
          </div>
          {widget?.placeholderType === 'image' ? (
            <img 
              src={isLive && liveThumbnail ? liveThumbnail : (widget?.placeholderBase64 || widget?.placeholderUrl || "https://picsum.photos/seed/stream/1280/720")} 
              alt="" 
              className="w-full h-full object-cover scale-105 group-hover:scale-100 transition-transform duration-700" 
              referrerPolicy="no-referrer" 
            />
          ) : (
            <video 
              src={widget?.placeholderUrl || undefined} 
              autoPlay 
              muted 
              loop 
              playsInline 
              className="w-full h-full object-cover scale-105 group-hover:scale-100 transition-transform duration-700"
            />
          )}
          
          <div className="absolute inset-0 bg-black/50 backdrop-blur-[2px] flex flex-col items-center justify-center text-center p-10">
            <motion.div 
              initial={{ scale: 0.8, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              className={cn("w-24 h-24 rounded-[2rem] flex items-center justify-center mb-6 shadow-2xl relative overflow-hidden", widget?.animationStyle === 'glow' && "shadow-[0_0_50px_rgba(255,255,255,0.2)]")}
              style={{ backgroundColor: themeColor }}
            >
              <div className="absolute inset-0 rounded-[2rem] animate-ping opacity-20" style={{ backgroundColor: themeColor }} />
              {widget?.channelAvatar ? (
                <img 
                  src={widget.channelAvatar} 
                  alt="" 
                  className="w-full h-full object-cover relative z-10"
                  referrerPolicy="no-referrer"
                />
              ) : (
                <Youtube className="text-white w-12 h-12 relative z-10" />
              )}
            </motion.div>
            
            <h2 className="text-white text-3xl font-black mb-1 tracking-tighter uppercase">{widget.name}</h2>
            {widget.channelTitle && (
              <p className="text-white/40 text-[10px] font-black uppercase tracking-[0.2em] mb-6">
                {widget.channelTitle}
              </p>
            )}
            
            {countdown && nextBroadcast ? (
              <div className="flex flex-col items-center gap-6 max-w-lg mx-auto">
                {nextBroadcast.thumbnailUrl && (
                  <div className="w-48 aspect-video rounded-2xl overflow-hidden shadow-2xl border border-white/10">
                    <img 
                      src={nextBroadcast.thumbnailUrl} 
                      alt={nextBroadcast.title}
                      className="w-full h-full object-cover"
                      referrerPolicy="no-referrer"
                    />
                  </div>
                )}
                <div className="flex flex-col items-center gap-4">
                  <div className="flex items-center gap-3">
                    <div className="h-[1px] w-8 bg-white/20" />
                    <p className="text-white/60 font-black uppercase tracking-[0.4em] text-[10px]">
                      Prochain Direct
                    </p>
                    <div className="h-[1px] w-8 bg-white/20" />
                  </div>
                  <div className="flex flex-col items-center">
                    <span className="text-white text-5xl font-black tracking-tighter mb-2 font-mono">
                      {countdown}
                    </span>
                    <span className="text-white text-lg font-black uppercase tracking-tight text-center">
                      {nextBroadcast.title || 'Sans titre'}
                    </span>
                    {nextBroadcast.description && (
                      <p className="text-white/40 text-[10px] font-medium mt-2 max-w-xs text-center line-clamp-2">
                        {nextBroadcast.description}
                      </p>
                    )}
                  </div>
                </div>
              </div>
            ) : (
              <div className="flex items-center gap-3">
                <div className="h-[1px] w-8 bg-white/20" />
                <p className="text-white/60 font-black uppercase tracking-[0.4em] text-[10px]">
                  {liveText}
                </p>
                <div className="h-[1px] w-8 bg-white/20" />
              </div>
            )}
          </div>
        </div>
      )}
      
      {/* Live Badge */}
      {isLive && widget.showLiveBadge !== false && (
        <div 
          className={cn(
            "absolute top-6 left-6 text-white px-4 py-2 rounded-xl text-[10px] font-black uppercase tracking-[0.2em] flex items-center gap-3 shadow-2xl border border-white/20",
            widget.animationStyle === 'pulse' && "animate-pulse"
          )}
          style={{ backgroundColor: themeColor, boxShadow: widget.animationStyle === 'glow' ? `0 0 20px ${themeColor}66` : undefined }}
        >
          <div className="w-2 h-2 bg-white rounded-full animate-pulse" />
          <div className="flex items-center gap-3 divide-x divide-white/20">
            <span>{widget.customLiveText || liveBadgeText}</span>
            {viewCount && widget.showViewCount && (
              <span className="pl-3 flex items-center gap-1.5">
                <Play className="w-3 h-3 fill-current" />
                {viewCount}
              </span>
            )}
          </div>
        </div>
      )}

      {/* Checking Status Overlay */}
      {checkingLive && !liveVideoId && (
        <div className="absolute inset-0 bg-black/60 backdrop-blur-sm flex flex-col items-center justify-center z-50">
          <div className="w-12 h-12 border-4 border-white/20 border-t-white rounded-full animate-spin mb-4" />
          <span className="text-white/60 text-[10px] font-black uppercase tracking-[0.3em]">Vérification du flux...</span>
        </div>
      )}
    </div>
  );
};

// --- Main App ---

const ProtectedRoute = ({ children }: { children: ReactNode }) => {
  const { user, loading } = useAuth();
  if (loading) return null;
  if (!user) return <Navigate to="/login" />;
  return <>{children}</>;
};

const SystemWrapper = ({ children }: { children: React.ReactNode }) => {
  const { isAdmin, loading: authLoading } = useAuth();
  const [systemSettings, setSystemSettings] = useState<any>(null);

  useEffect(() => {
    const unsub = onSnapshot(doc(db, 'system', 'settings'), (snapshot: any) => {
      if (snapshot.exists()) {
        setSystemSettings(snapshot.data());
      }
    }, (error) => {
      handleFirestoreError(error, OperationType.GET, 'system/settings');
    });
    return () => unsub();
  }, []);

  if (authLoading) return null;

  if (systemSettings?.maintenanceMode && !isAdmin) {
    return (
      <div className="min-h-screen bg-gray-900 flex items-center justify-center p-8 text-center">
        <div className="max-w-md">
          <div className="w-24 h-24 bg-red-600/20 rounded-[2.5rem] flex items-center justify-center mx-auto mb-8 border border-red-600/30">
            <Settings className="w-12 h-12 text-red-600 animate-spin-slow" />
          </div>
          <h1 className="text-4xl font-black text-white mb-4 tracking-tight">Maintenance en cours</h1>
          <p className="text-gray-400 leading-relaxed mb-8">
            Nous effectuons actuellement des mises à jour pour améliorer votre expérience. Revenez d'ici quelques instants.
          </p>
          <div className="p-6 bg-white/5 rounded-3xl border border-white/10">
            <p className="text-[10px] font-black text-gray-500 uppercase tracking-widest mb-2">Message de l'administrateur</p>
            <p className="text-sm text-gray-300 italic">"{systemSettings.announcement || 'Aucune information supplémentaire.'}"</p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <>
      {systemSettings?.announcement && !systemSettings?.maintenanceMode && (
        <div className="bg-red-600 text-white py-3 px-4 text-center font-bold text-sm shadow-lg relative z-[100]">
          <div className="max-w-7xl mx-auto flex items-center justify-center gap-3">
            <Bell className="w-4 h-4 animate-bounce" />
            {systemSettings.announcement}
          </div>
        </div>
      )}
      {children}
    </>
  );
};

export default function App() {
  return (
    <AuthProvider>
      <ErrorBoundary>
        <SystemWrapper>
          <Router>
            <Routes>
            <Route path="/login" element={<LoginPage />} />
            <Route path="/widget/:id" element={<WidgetEmbed />} />
            <Route path="/settings" element={
              <ProtectedRoute>
                <div className="min-h-screen bg-[#fafafa]">
                  <Navbar />
                  <SettingsPage />
                </div>
              </ProtectedRoute>
            } />
            <Route path="/" element={
              <ProtectedRoute>
                <div className="min-h-screen bg-[#fafafa]">
                  <Navbar />
                  <Dashboard />
                </div>
              </ProtectedRoute>
            } />
            <Route path="/builder" element={
              <ProtectedRoute>
                <div className="min-h-screen bg-[#fafafa]">
                  <Navbar />
                  <WidgetBuilder />
                </div>
              </ProtectedRoute>
            } />
            <Route path="/builder/:id" element={
              <ProtectedRoute>
                <div className="min-h-screen bg-[#fafafa]">
                  <Navbar />
                  <WidgetBuilder />
                </div>
              </ProtectedRoute>
            } />
            <Route path="/admin" element={
              <ProtectedRoute>
                <div className="min-h-screen bg-[#fafafa]">
                  <Navbar />
                  <AdminPanel />
                </div>
              </ProtectedRoute>
            } />
          </Routes>
        </Router>
      </SystemWrapper>
    </ErrorBoundary>
  </AuthProvider>
  );
}
