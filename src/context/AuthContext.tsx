import React, { createContext, useContext, useState, useEffect, ReactNode } from "react";
import { supabase } from "@/lib/supabase";
import { toast } from "sonner";
import { DEMO_ENABLED } from "@/lib/demo";

export type UserRole = "ADMIN" | "PPK" | "PPTK" | "STAF_DINAS" | "KONTRAKTOR_UMUM" | "KONSULTAN" | "KONTRAKTOR" | "PIMPINAN";

export interface User {
  id: string;
  email?: string;
  name: string;
  role: UserRole;
  nip?: string;
  isDemo?: boolean;
}

export const DEMO_USERS: User[] = [
  { id: "demo-admin", email: "admin@dpupr-pbd.go.id", name: "Admin Sistem DPUPR", role: "ADMIN", nip: "199001012015031001", isDemo: true },
  { id: "demo-pimpinan", email: "kadis@dpupr-pbd.go.id", name: "Kepala Dinas PUPR PBD", role: "PIMPINAN", nip: "197205121998031004", isDemo: true },
  { id: "demo-ppk", email: "ppk.binamarga@dpupr-pbd.go.id", name: "Ir. Yohanes Kambu, ST., MT", role: "PPK", nip: "198108172008011009", isDemo: true },
  { id: "demo-pptk", email: "pptk@dpupr-pbd.go.id", name: "Markus Solossa, ST", role: "PPTK", nip: "198504212011041002", isDemo: true },
  { id: "demo-staf", email: "pengawas@dpupr-pbd.go.id", name: "Hendrik Way, A.Md.T", role: "STAF_DINAS", nip: "199311102019031005", isDemo: true },
  { id: "demo-konsultan", email: "konsultan@supervisi-pbd.com", name: "CV. Cipta Papua Konsultan", role: "KONSULTAN", isDemo: true },
  { id: "demo-kontraktor", email: "kontraktor@papuamandiri.co.id", name: "PT. Papua Mandiri Konstruksi", role: "KONTRAKTOR", isDemo: true },
];

const DEMO_STORAGE_KEY = "sigap_demo_user_v1";

interface AuthContextType {
  user: User | null;
  login: (email: string, password: string) => Promise<boolean>;
  loginWithOAP: (email: string, password: string) => Promise<boolean>;
  loginAsDemo: (roleOrUser: UserRole | User) => void;
  logout: () => void;
  isAuthenticated: boolean;
  loading: boolean;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

const fetchUserProfile = async (userId: string, email?: string): Promise<User> => {
  const cacheKey = `sigap_profile_${userId}`;
  const { data: fresh, error } = await supabase
    .from("profiles")
    .select("name, role")
    .eq("id", userId)
    .single();

  // Simpan profil agar role tetap terbaca saat HP offline di lapangan
  let profile = fresh as { name?: string; role?: string } | null;
  if (profile) {
    localStorage.setItem(cacheKey, JSON.stringify(profile));
  } else if (error) {
    try {
      profile = JSON.parse(localStorage.getItem(cacheKey) || "null");
    } catch {
      profile = null;
    }
  }

  return {
    id: userId,
    email: email,
    name: profile?.name || email?.split("@")[0] || "User",
    role: (profile?.role as UserRole) || "KONTRAKTOR",
  };
};

export const AuthProvider = ({ children }: { children: ReactNode }) => {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    // Check active sessions and sets the user
    const checkSession = async () => {
      // 1. Check demo user in localStorage first
      const savedDemo = DEMO_ENABLED ? localStorage.getItem(DEMO_STORAGE_KEY) : null;
      if (!DEMO_ENABLED) localStorage.removeItem(DEMO_STORAGE_KEY);
      if (savedDemo) {
        try {
          setUser(JSON.parse(savedDemo));
          setLoading(false);
          return;
        } catch (e) {
          localStorage.removeItem(DEMO_STORAGE_KEY);
        }
      }

      // 2. Otherwise check Supabase session
      try {
        const { data: { session } } = await supabase.auth.getSession();
        if (session?.user) {
          const profile = await fetchUserProfile(session.user.id, session.user.email);
          setUser(profile);
        }
      } catch (e) {
        console.warn("Supabase session check failed, running in local mode", e);
      }
      setLoading(false);
    };

    checkSession();

    // Listen for changes on auth state
    const { data: { subscription } } = supabase.auth.onAuthStateChange(async (_event, session) => {
      if (session?.user) {
        localStorage.removeItem(DEMO_STORAGE_KEY);
        const profile = await fetchUserProfile(session.user.id, session.user.email);
        setUser(profile);
      } else if (!(DEMO_ENABLED && localStorage.getItem(DEMO_STORAGE_KEY))) {
        setUser(null);
      }
    });

    return () => subscription.unsubscribe();
  }, []);

  const loginAsDemo = (roleOrUser: UserRole | User) => {
    if (!DEMO_ENABLED) return;
    const demoUser = typeof roleOrUser === "string"
      ? (DEMO_USERS.find(u => u.role === roleOrUser) || DEMO_USERS[0])
      : roleOrUser;
    localStorage.setItem(DEMO_STORAGE_KEY, JSON.stringify(demoUser));
    setUser(demoUser);
    toast.success(`Masuk Mode Demo Lokal sebagai ${demoUser.name} (${demoUser.role})`);
  };

  const login = async (email: string, password: string): Promise<boolean> => {
    // Check if email matches a demo user first for quick local testing
    const matchedDemo = DEMO_USERS.find(u => u.email?.toLowerCase() === email.toLowerCase());
    if (DEMO_ENABLED && matchedDemo && (password === "demo123" || password === "123456" || password === "admin123")) {
      loginAsDemo(matchedDemo);
      return true;
    }

    try {
      const { error } = await supabase.auth.signInWithPassword({
        email,
        password,
      });

      if (error) {
        toast.error(error.message);
        return false;
      }

      toast.success("Login berhasil!");
      return true;
    } catch (err) {
      console.error(err);
      toast.error("Terjadi kesalahan saat login");
      return false;
    }
  };

  // Login kontraktor memakai akun aplikasi Pendataan Kontraktor OAP.
  // Server (/api/oap-login) memverifikasi ke OAP lalu memberi token sekali pakai Supabase.
  const loginWithOAP = async (email: string, password: string): Promise<boolean> => {
    try {
      const res = await fetch("/api/oap-login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.token_hash) {
        toast.error(data.error || "Login dengan akun OAP gagal");
        return false;
      }
      const { error } = await supabase.auth.verifyOtp({ token_hash: data.token_hash, type: "magiclink" });
      if (error) {
        toast.error(error.message);
        return false;
      }
      toast.success("Login berhasil dengan akun Pendataan Kontraktor OAP");
      return true;
    } catch (err) {
      console.error(err);
      toast.error("Terjadi kesalahan saat login dengan akun OAP");
      return false;
    }
  };

  const logout = async () => {
    localStorage.removeItem(DEMO_STORAGE_KEY);
    try {
      await supabase.auth.signOut();
    } catch (e) {
      // ignore offline error
    }
    setUser(null);
    toast.info("Anda telah logout.");
  };

  return (
    <AuthContext.Provider value={{ user, login, loginWithOAP, loginAsDemo, logout, isAuthenticated: !!user, loading }}>
      {!loading && children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return context;
};
