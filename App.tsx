import React, { useState, useRef, useEffect } from "react";
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  ScrollView,
  StyleSheet,
  SafeAreaView,
  Linking,
  Alert,
  KeyboardAvoidingView,
  Platform,
  StatusBar,
} from "react-native";
import { io, Socket } from "socket.io-client";

const COLORS = {
  primary: "#2563EB",
  primaryLight: "#EFF6FF",
  secondary: "#0D9488",
  background: "#F8FAFC",
  card: "#FFFFFF",
  text: "#0F172A",
  textMuted: "#64748B",
  border: "#E2E8F0",
  danger: "#EF4444",
  success: "#16A34A",
};

interface Expert {
  id: string;
  _id?: string;
  name: string;
  role: string;
  specialty: string;
  languages: string;
  experience: string;
  rating: number;
  pricePerSession: number;
  isOnline: boolean;
  bio: string;
}

interface Message {
  id: string;
  sender: "user" | "ai";
  text: string;
}

interface PaidMessage {
  _id?: string;
  sender: string;
  text: string;
}

interface BookingItem {
  _id: string;
  userNickname: string;
  expertId: string;
  expertName: string;
  amount: number;
  status: string;
  roomId: string;
  createdAt: string;
}

const DEFAULT_EXPERTS: Expert[] = [
  {
    id: "1",
    name: "Dr. Ananya Sharma",
    role: "Counseling Psychologist",
    specialty: "Overthinking, Anxiety & Stress",
    languages: "Hindi, English",
    experience: "6+ Years",
    rating: 4.9,
    pricePerSession: 199,
    isOnline: true,
    bio: "6 saal se students aur working professionals ko stress aur anxiety handle karne me guide kar rahi hain.",
  },
  {
    id: "2",
    name: "Rohan Verma",
    role: "Verified Life Listener",
    specialty: "Breakup, Loneliness & Family",
    languages: "Hindi, Hinglish",
    experience: "4+ Years",
    rating: 4.8,
    pricePerSession: 99,
    isOnline: true,
    bio: "Bina kisi judgment ke aapki baat sunne aur practical mental clarity dene ke liye hamesha available.",
  },
];

const MOODS = [
  "😔 Stressed",
  "😕 Confused",
  "💔 Heartbroken",
  "😰 Anxious",
  "🙂 Okay",
];

const BACKEND_URL =
  Platform.OS === "web" ? "http://localhost:5000" : "http://192.168.1.5:5000";

// Instant localStorage helper (taaki refresh par logout na ho)
const getSavedUser = () => {
  if (Platform.OS === "web" && typeof window !== "undefined") {
    return window.localStorage.getItem("margdarshan_user") || "";
  }
  return "";
};

export default function App() {
  const initialUser = getSavedUser();

  const [screen, setScreen] = useState<
    "Auth" | "Home" | "AIChat" | "ExpertDetail" | "PaidChat"
  >(initialUser ? "Home" : "Auth");
  const [finalName, setFinalName] = useState(initialUser || "Saathi");

  // Auth States
  const [authMode, setAuthMode] = useState<"login" | "signup">("login");
  const [nameInput, setNameInput] = useState("");
  const [emailInput, setEmailInput] = useState("");
  const [passwordInput, setPasswordInput] = useState("");
  const [authLoading, setAuthLoading] = useState(false);

  // App Data States
  const [selectedMood, setSelectedMood] = useState<string | null>(null);
  const [selectedExpert, setSelectedExpert] = useState<Expert | null>(null);
  const [expertsList, setExpertsList] = useState<Expert[]>(DEFAULT_EXPERTS);
  const [myBookings, setMyBookings] = useState<BookingItem[]>([]);

  // AI Chat States
  const [messages, setMessages] = useState<Message[]>([
    {
      id: "1",
      sender: "ai",
      text: "Namaste! Main aapka AI Saathi hoon. Aap bina kisi jhijhak ke apne mann ki baat yahan likh sakte hain. Aaj kya chal raha hai dimaag me?",
    },
  ]);
  const [inputText, setInputText] = useState("");
  const [isTyping, setIsTyping] = useState(false);

  // Paid Chat States
  const [activeRoomId, setActiveRoomId] = useState<string | null>(null);
  const [activeExpertName, setActiveExpertName] = useState<string>("Sarathi");
  const [isSessionEnded, setIsSessionEnded] = useState(false);
  const [paidMessages, setPaidMessages] = useState<PaidMessage[]>([]);
  const [paidInput, setPaidInput] = useState("");
  const socketRef = useRef<Socket | null>(null);

  const aiScrollRef = useRef<any>(null);
  const paidScrollRef = useRef<any>(null);

  // --- ON LOAD: CHECK PAYMENT REDIRECT ---
  useEffect(() => {
    if (Platform.OS === "web" && typeof window !== "undefined") {
      const params = new URLSearchParams(window.location.search);
      const redirectRoomId = params.get("roomId");
      const redirectExpert = params.get("expertName");
      const savedUser =
        window.localStorage.getItem("margdarshan_user") || "Saathi";

      if (redirectRoomId && redirectExpert) {
        window.history.replaceState({}, "", window.location.pathname);
        setFinalName(savedUser);
        openRoomDirectly(redirectRoomId, redirectExpert, savedUser, false);
      }
    }

    return () => {
      socketRef.current?.disconnect();
    };
  }, []);

  // --- LOAD EXPERTS & BOOKINGS ON HOME ---
  useEffect(() => {
    if (screen === "Home") {
      fetchMyBookings(finalName);
      fetchExperts();
    }
  }, [screen, finalName]);

  const fetchExperts = async () => {
    try {
      const res = await fetch(`${BACKEND_URL}/api/experts`);
      const dbExperts = await res.json();
      if (Array.isArray(dbExperts)) {
        const formatted = dbExperts.map((e: any) => ({
          ...e,
          id: e._id,
          isOnline: e.isOnline ?? true,
          rating: e.rating || 4.8,
        }));
        setExpertsList([...formatted, ...DEFAULT_EXPERTS]);
      }
    } catch (e) {
      console.log("Experts load error:", e);
    }
  };

  const fetchMyBookings = async (userName: string) => {
    try {
      const res = await fetch(
        `${BACKEND_URL}/api/my-bookings/${encodeURIComponent(userName)}`,
      );
      const data = await res.json();
      if (Array.isArray(data)) setMyBookings(data);
    } catch (e) {
      console.log("Bookings fetch error:", e);
    }
  };

  const saveUserLogin = (name: string) => {
    setFinalName(name);
    if (Platform.OS === "web" && typeof window !== "undefined") {
      window.localStorage.setItem("margdarshan_user", name);
    }
    setScreen("Home");
  };

  const handleLogout = () => {
    if (Platform.OS === "web" && typeof window !== "undefined") {
      window.localStorage.removeItem("margdarshan_user");
    }
    socketRef.current?.disconnect();
    setScreen("Auth");
  };

  const handleAuth = async () => {
    if (!emailInput.trim() || !passwordInput.trim()) {
      Alert.alert("Error", "Email aur Password dono bharein.");
      return;
    }
    setAuthLoading(true);
    try {
      const endpoint =
        authMode === "signup" ? "/api/auth/signup" : "/api/auth/login";
      const res = await fetch(`${BACKEND_URL}${endpoint}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: nameInput.trim(),
          email: emailInput.trim(),
          password: passwordInput.trim(),
        }),
      });
      const data = await res.json();
      if (data.success) {
        saveUserLogin(data.user.name);
      } else {
        Alert.alert("Error", data.error || "Authentication failed");
      }
    } catch (e) {
      Alert.alert("Error", "Backend server se connect nahi ho paya.");
    } finally {
      setAuthLoading(false);
    }
  };

  const handleGuestContinue = () => {
    const guestName =
      nameInput.trim() || `Saathi_${Math.floor(1000 + Math.random() * 9000)}`;
    saveUserLogin(guestName);
  };

  const openRoomDirectly = async (
    roomId: string,
    expertName: string,
    userName: string,
    ended: boolean,
  ) => {
    try {
      setActiveRoomId(roomId);
      setActiveExpertName(expertName);
      setIsSessionEnded(ended);

      const res = await fetch(`${BACKEND_URL}/api/messages/${roomId}`);
      const oldMsgs = await res.json();

      if (Array.isArray(oldMsgs) && oldMsgs.length > 0) {
        setPaidMessages(oldMsgs);
      } else {
        setPaidMessages([
          {
            sender: expertName,
            text: `Namaste ${userName}, main ${expertName} hoon. Aap bina jhijhak apni baat share kar sakte hain.`,
          },
        ]);
      }

      socketRef.current?.disconnect();
      if (!ended) {
        const socket = io(BACKEND_URL);
        socketRef.current = socket;
        socket.emit("join_room", roomId);
        socket.on("receive_message", (msg: PaidMessage) => {
          setPaidMessages((prev) => [...prev, msg]);
        });
        socket.on("session_ended", () => {
          setIsSessionEnded(true);
          socket.disconnect();
        });
      }

      setScreen("PaidChat");
    } catch (e) {
      Alert.alert("Error", "Chat load nahi ho payi.");
    }
  };

  // --- DIRECT END SESSION (Bina popup block hue) ---
  const handleEndSession = async () => {
    if (!activeRoomId) return;
    try {
      const res = await fetch(
        `${BACKEND_URL}/api/bookings/end/${activeRoomId}`,
        { method: "POST" },
      );
      const data = await res.json();
      if (data.success) {
        socketRef.current?.disconnect();
        setIsSessionEnded(true);
        fetchMyBookings(finalName);
        setScreen("Home");
      } else {
        Alert.alert("Error", "Session end nahi hua. Server check karein.");
      }
    } catch (e) {
      Alert.alert("Error", "Backend se connect nahi ho paya.");
    }
  };

  const handleSOS = () => {
    Alert.alert(
      "Urgent Help (Tele-MANAS)",
      "Government of India ki free 24/7 Mental Health Helpline: 14416",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Call 14416",
          style: "destructive",
          onPress: () => Linking.openURL("tel:14416"),
        },
      ],
    );
  };

  const handleSendMessage = async () => {
    if (!inputText.trim() || isTyping) return;
    const userMsg: Message = {
      id: Date.now().toString(),
      sender: "user",
      text: inputText.trim(),
    };
    const currentHistory = [...messages];
    setMessages((prev) => [...prev, userMsg]);
    setInputText("");
    setIsTyping(true);

    try {
      const res = await fetch(`${BACKEND_URL}/api/ai-chat`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message: userMsg.text,
          history: currentHistory,
        }),
      });
      const data = await res.json();
      setMessages((prev) => [
        ...prev,
        {
          id: (Date.now() + 1).toString(),
          sender: "ai",
          text: data.reply || "Kuch technical issue aa gaya.",
        },
      ]);
    } catch (error) {
      setMessages((prev) => [
        ...prev,
        {
          id: (Date.now() + 1).toString(),
          sender: "ai",
          text: "Server se connect nahi ho paya.",
        },
      ]);
    } finally {
      setIsTyping(false);
    }
  };

  const handleBookChat = (expert: Expert) => {
    const returnUrl =
      Platform.OS === "web" && typeof window !== "undefined"
        ? window.location.origin
        : "";
    const url = `${BACKEND_URL}/pay?amount=${expert.pricePerSession}&user=${encodeURIComponent(
      finalName,
    )}&expertId=${expert.id}&expertName=${encodeURIComponent(expert.name)}&returnUrl=${encodeURIComponent(
      returnUrl,
    )}`;

    if (Platform.OS === "web" && typeof window !== "undefined") {
      window.location.href = url;
    } else {
      Linking.openURL(url);
    }
  };

  const handleSendPaidMessage = () => {
    if (
      !paidInput.trim() ||
      !activeRoomId ||
      !socketRef.current ||
      isSessionEnded
    )
      return;
    socketRef.current.emit("send_message", {
      roomId: activeRoomId,
      sender: finalName,
      text: paidInput.trim(),
    });
    setPaidInput("");
  };

  // ==================== 1. AUTH SCREEN ====================
  if (screen === "Auth") {
    return (
      <SafeAreaView style={styles.container}>
        <StatusBar barStyle="dark-content" />
        <ScrollView contentContainerStyle={styles.welcomeContent}>
          <Text style={styles.badge}>🔒 100% Private & Safe</Text>
          <Text style={styles.title}>MARGDARSHAN</Text>
          <Text style={styles.subtitle}>
            Apni pareshani bina kisi jhijhak ke share karein. Free AI Saathi aur
            Verified Experts ke saath.
          </Text>

          <View style={styles.card}>
            <View style={styles.authTabs}>
              <TouchableOpacity
                style={[
                  styles.authTab,
                  authMode === "login" && styles.authTabActive,
                ]}
                onPress={() => setAuthMode("login")}
              >
                <Text
                  style={[
                    styles.authTabText,
                    authMode === "login" && styles.authTabTextActive,
                  ]}
                >
                  Login
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[
                  styles.authTab,
                  authMode === "signup" && styles.authTabActive,
                ]}
                onPress={() => setAuthMode("signup")}
              >
                <Text
                  style={[
                    styles.authTabText,
                    authMode === "signup" && styles.authTabTextActive,
                  ]}
                >
                  Sign Up
                </Text>
              </TouchableOpacity>
            </View>

            {authMode === "signup" && (
              <TextInput
                style={styles.input}
                placeholder="Apna Name ya Nickname"
                placeholderTextColor={COLORS.textMuted}
                value={nameInput}
                onChangeText={setNameInput}
              />
            )}

            <TextInput
              style={styles.input}
              placeholder="Email Address"
              placeholderTextColor={COLORS.textMuted}
              keyboardType="email-address"
              autoCapitalize="none"
              value={emailInput}
              onChangeText={setEmailInput}
            />

            <TextInput
              style={styles.input}
              placeholder="Password"
              placeholderTextColor={COLORS.textMuted}
              secureTextEntry
              value={passwordInput}
              onChangeText={setPasswordInput}
            />

            <TouchableOpacity
              style={styles.button}
              onPress={handleAuth}
              disabled={authLoading}
            >
              <Text style={styles.buttonText}>
                {authLoading
                  ? "Please wait..."
                  : authMode === "login"
                    ? "Login →"
                    : "Create Account →"}
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.guestBtn}
              onPress={handleGuestContinue}
            >
              <Text style={styles.guestBtnText}>
                Continue Anonymously (Guest)
              </Text>
            </TouchableOpacity>
          </View>
        </ScrollView>
      </SafeAreaView>
    );
  }

  // ==================== 2. AI CHAT SCREEN ====================
  if (screen === "AIChat") {
    return (
      <SafeAreaView style={styles.container}>
        <View style={styles.topBar}>
          <TouchableOpacity onPress={() => setScreen("Home")}>
            <Text style={styles.backBtn}>← Back</Text>
          </TouchableOpacity>
          <Text style={styles.topBarTitle}>🤖 AI Saathi (Free)</Text>
          <View style={{ width: 50 }} />
        </View>

        <KeyboardAvoidingView
          style={{ flex: 1 }}
          behavior={Platform.OS === "ios" ? "padding" : undefined}
        >
          <ScrollView
            ref={aiScrollRef}
            onContentSizeChange={() =>
              aiScrollRef.current?.scrollToEnd({ animated: true })
            }
            contentContainerStyle={styles.chatList}
          >
            {messages.map((msg) => (
              <View
                key={msg.id}
                style={[
                  styles.msgBubble,
                  msg.sender === "user" ? styles.userBubble : styles.aiBubble,
                ]}
              >
                <Text
                  style={
                    msg.sender === "user"
                      ? styles.userMsgText
                      : styles.aiMsgText
                  }
                >
                  {msg.text}
                </Text>
              </View>
            ))}
            {isTyping && (
              <Text style={styles.typingText}>AI Saathi likh raha hai...</Text>
            )}
          </ScrollView>

          <View style={styles.chatInputRow}>
            <TextInput
              style={styles.chatInput}
              placeholder="Apne mann ki baat likhein..."
              placeholderTextColor={COLORS.textMuted}
              value={inputText}
              onChangeText={setInputText}
            />
            <TouchableOpacity
              style={[styles.sendBtn, isTyping && { opacity: 0.6 }]}
              onPress={handleSendMessage}
              disabled={isTyping}
            >
              <Text style={styles.sendBtnText}>Send</Text>
            </TouchableOpacity>
          </View>
        </KeyboardAvoidingView>
      </SafeAreaView>
    );
  }

  // ==================== 3. EXPERT DETAIL SCREEN ====================
  if (screen === "ExpertDetail" && selectedExpert) {
    return (
      <SafeAreaView style={styles.container}>
        <View style={styles.topBar}>
          <TouchableOpacity onPress={() => setScreen("Home")}>
            <Text style={styles.backBtn}>← Back</Text>
          </TouchableOpacity>
          <Text style={styles.topBarTitle}>Sarathi Profile</Text>
          <View style={{ width: 50 }} />
        </View>

        <ScrollView contentContainerStyle={styles.scroll}>
          <View style={styles.profileHeader}>
            <View style={styles.bigAvatar}>
              <Text style={styles.bigAvatarText}>{selectedExpert.name[0]}</Text>
            </View>
            <Text style={styles.detailName}>{selectedExpert.name}</Text>
            <Text style={styles.detailRole}>{selectedExpert.role}</Text>
            <Text style={styles.detailMeta}>
              ⭐ {selectedExpert.rating} • {selectedExpert.experience} •{" "}
              {selectedExpert.languages}
            </Text>
          </View>

          <View style={styles.card}>
            <Text style={styles.label}>About Sarathi</Text>
            <Text style={styles.bioText}>{selectedExpert.bio}</Text>
            <Text style={[styles.label, { marginTop: 14 }]}>Specialty</Text>
            <Text style={styles.bioText}>{selectedExpert.specialty}</Text>
          </View>

          <View style={styles.bookingRow}>
            <TouchableOpacity
              style={[styles.bookBtn, { backgroundColor: COLORS.primary }]}
              onPress={() => handleBookChat(selectedExpert)}
            >
              <Text style={styles.buttonText}>
                💬 Pay & Book Chat (₹{selectedExpert.pricePerSession})
              </Text>
            </TouchableOpacity>
          </View>
        </ScrollView>
      </SafeAreaView>
    );
  }

  // ==================== 4. LIVE 1-ON-1 PAID CHAT SCREEN ====================
  if (screen === "PaidChat") {
    return (
      <SafeAreaView style={styles.container}>
        <View style={styles.topBar}>
          <TouchableOpacity
            onPress={() => {
              socketRef.current?.disconnect();
              setScreen("Home");
            }}
          >
            <Text style={styles.backBtn}>← Back</Text>
          </TouchableOpacity>
          <Text style={styles.topBarTitle}>💬 {activeExpertName}</Text>
          {!isSessionEnded ? (
            <TouchableOpacity
              style={styles.endSessionBtn}
              onPress={handleEndSession}
            >
              <Text style={styles.endSessionText}>End Session</Text>
            </TouchableOpacity>
          ) : (
            <Text
              style={{
                color: COLORS.textMuted,
                fontWeight: "700",
                fontSize: 12,
              }}
            >
              ENDED
            </Text>
          )}
        </View>

        <KeyboardAvoidingView
          style={{ flex: 1 }}
          behavior={Platform.OS === "ios" ? "padding" : undefined}
        >
          <ScrollView
            ref={paidScrollRef}
            onContentSizeChange={() =>
              paidScrollRef.current?.scrollToEnd({ animated: true })
            }
            contentContainerStyle={styles.chatList}
          >
            {paidMessages.map((msg, idx) => {
              const isMe = msg.sender === finalName;
              return (
                <View
                  key={msg._id || idx}
                  style={[
                    styles.msgBubble,
                    isMe ? styles.userBubble : styles.aiBubble,
                  ]}
                >
                  <Text style={isMe ? styles.userMsgText : styles.aiMsgText}>
                    {msg.text}
                  </Text>
                </View>
              );
            })}
          </ScrollView>

          {isSessionEnded ? (
            <View style={styles.endedBanner}>
              <Text style={styles.endedBannerText}>
                Ye session end ho chuka hai (Read-only history)
              </Text>
            </View>
          ) : (
            <View style={styles.chatInputRow}>
              <TextInput
                style={styles.chatInput}
                placeholder="Sarathi ko message likhein..."
                placeholderTextColor={COLORS.textMuted}
                value={paidInput}
                onChangeText={setPaidInput}
              />
              <TouchableOpacity
                style={styles.sendBtn}
                onPress={handleSendPaidMessage}
              >
                <Text style={styles.sendBtnText}>Send</Text>
              </TouchableOpacity>
            </View>
          )}
        </KeyboardAvoidingView>
      </SafeAreaView>
    );
  }

  // ==================== 5. HOME SCREEN ====================
  return (
    <SafeAreaView style={styles.container}>
      <StatusBar barStyle="dark-content" />
      <ScrollView contentContainerStyle={styles.scroll}>
        <View style={styles.header}>
          <View>
            <Text style={styles.greeting}>Namaste, {finalName} 👋</Text>
            <Text style={styles.subGreeting}>Aaj aapka mann kaisa hai?</Text>
          </View>
          <View style={{ flexDirection: "row", gap: 8 }}>
            <TouchableOpacity style={styles.sosBtn} onPress={handleSOS}>
              <Text style={styles.sosText}>SOS</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.logoutBtn} onPress={handleLogout}>
              <Text style={styles.logoutText}>Logout</Text>
            </TouchableOpacity>
          </View>
        </View>

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          style={styles.moodRow}
        >
          {MOODS.map((mood) => (
            <TouchableOpacity
              key={mood}
              style={[
                styles.moodChip,
                selectedMood === mood && styles.moodChipActive,
              ]}
              onPress={() => setSelectedMood(mood)}
            >
              <Text
                style={[
                  styles.moodText,
                  selectedMood === mood && styles.moodTextActive,
                ]}
              >
                {mood}
              </Text>
            </TouchableOpacity>
          ))}
        </ScrollView>

        <TouchableOpacity
          style={styles.aiCard}
          onPress={() => setScreen("AIChat")}
        >
          <View style={styles.aiBadge}>
            <Text style={styles.aiBadgeText}>
              ✨ 100% FREE • 24/7 AVAILABLE
            </Text>
          </View>
          <Text style={styles.aiTitle}>AI Saathi se Baat Karein</Text>
          <Text style={styles.aiDesc}>
            Turant apne mann ki baat likhein aur bina kisi jhijhak ke calm
            guidance paayein.
          </Text>
          <View style={styles.aiBtn}>
            <Text style={styles.aiBtnText}>Start Free Chat →</Text>
          </View>
        </TouchableOpacity>

        {/* MY PAID SESSIONS */}
        <View style={styles.sessionHeaderRow}>
          <Text style={styles.sectionTitle}>💬 My Paid Sessions</Text>
          <TouchableOpacity
            onPress={() => {
              fetchMyBookings(finalName);
              fetchExperts();
            }}
          >
            <Text style={styles.refreshText}>↻ Refresh</Text>
          </TouchableOpacity>
        </View>
        {myBookings.length === 0 ? (
          <Text style={styles.emptySessionText}>
            Abhi aapki koi paid session nahi hai.
          </Text>
        ) : (
          myBookings.map((b) => (
            <TouchableOpacity
              key={b._id}
              style={[
                styles.sessionCard,
                b.status === "ended" && {
                  opacity: 0.7,
                  borderColor: COLORS.border,
                  backgroundColor: COLORS.card,
                },
              ]}
              onPress={() =>
                openRoomDirectly(
                  b.roomId,
                  b.expertName,
                  finalName,
                  b.status === "ended",
                )
              }
            >
              <View>
                <Text style={styles.sessionExpert}>{b.expertName}</Text>
                <Text style={styles.sessionMeta}>
                  Paid ₹{b.amount} •{" "}
                  {b.status === "ended"
                    ? "Completed (View History)"
                    : "Active Session"}
                </Text>
              </View>
              <Text style={styles.openChatTag}>
                {b.status === "ended" ? "History →" : "Open →"}
              </Text>
            </TouchableOpacity>
          ))
        )}

        {/* LIVE VERIFIED EXPERTS (Backend + Default) */}
        <Text style={[styles.sectionTitle, { marginTop: 22 }]}>
          Verified Sarathis (1-on-1 Chat)
        </Text>
        <Text style={styles.sectionSub}>
          Real insaan se privately baat karein
        </Text>

        {expertsList.map((expert) => (
          <TouchableOpacity
            key={expert.id}
            style={styles.expertCard}
            onPress={() => {
              setSelectedExpert(expert);
              setScreen("ExpertDetail");
            }}
          >
            <View style={styles.expertTop}>
              <View style={styles.avatar}>
                <Text style={styles.avatarText}>{expert.name[0]}</Text>
              </View>
              <View style={{ flex: 1, marginLeft: 12 }}>
                <View style={styles.nameRow}>
                  <Text style={styles.expertName}>{expert.name}</Text>
                  <Text style={styles.rating}>⭐ {expert.rating}</Text>
                </View>
                <Text style={styles.expertRole}>{expert.role}</Text>
                <Text style={styles.expertSpec}>{expert.specialty}</Text>
              </View>
            </View>
            <View style={styles.expertBottom}>
              <Text
                style={{
                  color: expert.isOnline ? COLORS.success : COLORS.textMuted,
                  fontWeight: "600",
                  fontSize: 12,
                }}
              >
                ● {expert.isOnline ? "Online Now" : "Offline"}
              </Text>
              <Text style={styles.price}>
                ₹{expert.pricePerSession} / session
              </Text>
            </View>
          </TouchableOpacity>
        ))}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.background,
    paddingTop: Platform.OS === "android" ? 25 : 0,
  },
  welcomeContent: { flexGrow: 1, justifyContent: "center", padding: 24 },
  badge: {
    alignSelf: "flex-start",
    backgroundColor: COLORS.primaryLight,
    color: COLORS.primary,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 20,
    fontWeight: "600",
    fontSize: 12,
    marginBottom: 16,
  },
  title: {
    fontSize: 32,
    fontWeight: "800",
    color: COLORS.text,
    letterSpacing: 1,
  },
  subtitle: {
    fontSize: 15,
    color: COLORS.textMuted,
    marginTop: 8,
    lineHeight: 22,
  },
  card: {
    backgroundColor: COLORS.card,
    padding: 20,
    borderRadius: 16,
    marginTop: 20,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  authTabs: {
    flexDirection: "row",
    backgroundColor: COLORS.background,
    borderRadius: 10,
    padding: 4,
    marginBottom: 16,
  },
  authTab: {
    flex: 1,
    paddingVertical: 10,
    alignItems: "center",
    borderRadius: 8,
  },
  authTabActive: { backgroundColor: COLORS.card, elevation: 1 },
  authTabText: { fontWeight: "700", color: COLORS.textMuted },
  authTabTextActive: { color: COLORS.primary },
  label: {
    fontSize: 14,
    fontWeight: "700",
    color: COLORS.text,
    marginBottom: 8,
  },
  input: {
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 10,
    padding: 14,
    fontSize: 15,
    color: COLORS.text,
    marginBottom: 12,
  },
  button: {
    backgroundColor: COLORS.primary,
    padding: 15,
    borderRadius: 12,
    alignItems: "center",
    marginTop: 4,
  },
  buttonText: { color: "#FFF", fontSize: 15, fontWeight: "700" },
  guestBtn: { marginTop: 14, alignItems: "center", padding: 8 },
  guestBtnText: { color: COLORS.textMuted, fontWeight: "600", fontSize: 13 },
  scroll: { padding: 20, paddingBottom: 40 },
  header: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 16,
  },
  greeting: { fontSize: 20, fontWeight: "800", color: COLORS.text },
  subGreeting: { fontSize: 13, color: COLORS.textMuted, marginTop: 2 },
  sosBtn: {
    backgroundColor: COLORS.danger,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 20,
  },
  sosText: { color: "#FFF", fontWeight: "800", fontSize: 12 },
  logoutBtn: {
    backgroundColor: COLORS.border,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 20,
  },
  logoutText: { color: COLORS.text, fontWeight: "700", fontSize: 12 },
  moodRow: { marginBottom: 20 },
  moodChip: {
    backgroundColor: COLORS.card,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 20,
    marginRight: 10,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  moodChipActive: {
    backgroundColor: COLORS.primary,
    borderColor: COLORS.primary,
  },
  moodText: { color: COLORS.text, fontWeight: "600", fontSize: 13 },
  moodTextActive: { color: "#FFF" },
  aiCard: {
    backgroundColor: COLORS.secondary,
    borderRadius: 18,
    padding: 20,
    marginBottom: 24,
  },
  aiBadge: {
    alignSelf: "flex-start",
    backgroundColor: "rgba(255,255,255,0.2)",
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
    marginBottom: 10,
  },
  aiBadgeText: { color: "#FFF", fontSize: 11, fontWeight: "700" },
  aiTitle: { color: "#FFF", fontSize: 22, fontWeight: "800" },
  aiDesc: { color: "#E2E8F0", fontSize: 14, marginTop: 6, lineHeight: 20 },
  aiBtn: {
    backgroundColor: "#FFF",
    alignSelf: "flex-start",
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 10,
    marginTop: 16,
  },
  aiBtnText: { color: COLORS.secondary, fontWeight: "700", fontSize: 14 },
  sessionHeaderRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 10,
  },
  refreshText: { color: COLORS.primary, fontWeight: "700", fontSize: 13 },
  emptySessionText: { fontSize: 13, color: COLORS.textMuted, marginBottom: 8 },
  sessionCard: {
    backgroundColor: COLORS.primaryLight,
    borderColor: COLORS.primary,
    borderWidth: 1,
    borderRadius: 14,
    padding: 14,
    marginBottom: 10,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  sessionExpert: { fontSize: 15, fontWeight: "700", color: COLORS.text },
  sessionMeta: { fontSize: 12, color: COLORS.textMuted, marginTop: 2 },
  openChatTag: { color: COLORS.primary, fontWeight: "800", fontSize: 13 },
  sectionTitle: { fontSize: 18, fontWeight: "800", color: COLORS.text },
  sectionSub: {
    fontSize: 13,
    color: COLORS.textMuted,
    marginBottom: 14,
    marginTop: 2,
  },
  expertCard: {
    backgroundColor: COLORS.card,
    borderRadius: 16,
    padding: 16,
    marginBottom: 14,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  expertTop: { flexDirection: "row", alignItems: "center" },
  avatar: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: COLORS.primaryLight,
    justifyContent: "center",
    alignItems: "center",
  },
  avatarText: { fontSize: 22, fontWeight: "800", color: COLORS.primary },
  nameRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  expertName: { fontSize: 16, fontWeight: "700", color: COLORS.text },
  rating: { fontSize: 13, fontWeight: "700", color: "#D97706" },
  expertRole: {
    fontSize: 13,
    color: COLORS.primary,
    fontWeight: "600",
    marginTop: 2,
  },
  expertSpec: { fontSize: 12, color: COLORS.textMuted, marginTop: 2 },
  expertBottom: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginTop: 14,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
  },
  price: { fontSize: 14, fontWeight: "800", color: COLORS.text },
  topBar: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    padding: 16,
    backgroundColor: COLORS.card,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  backBtn: { color: COLORS.primary, fontSize: 15, fontWeight: "700" },
  topBarTitle: { fontSize: 17, fontWeight: "800", color: COLORS.text },
  endSessionBtn: {
    backgroundColor: COLORS.danger,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
  },
  endSessionText: { color: "#FFF", fontSize: 12, fontWeight: "700" },
  endedBanner: {
    padding: 14,
    backgroundColor: "#FEF2F2",
    alignItems: "center",
    borderTopWidth: 1,
    borderTopColor: "#FECACA",
  },
  endedBannerText: { color: COLORS.danger, fontWeight: "600", fontSize: 13 },
  chatList: { padding: 16, paddingBottom: 24 },
  msgBubble: {
    maxWidth: "80%",
    padding: 14,
    borderRadius: 16,
    marginBottom: 12,
  },
  userBubble: {
    alignSelf: "flex-end",
    backgroundColor: COLORS.primary,
    borderBottomRightRadius: 4,
  },
  aiBubble: {
    alignSelf: "flex-start",
    backgroundColor: COLORS.card,
    borderBottomLeftRadius: 4,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  userMsgText: { color: "#FFF", fontSize: 15, lineHeight: 21 },
  aiMsgText: { color: COLORS.text, fontSize: 15, lineHeight: 21 },
  typingText: {
    color: COLORS.textMuted,
    fontSize: 13,
    fontStyle: "italic",
    marginLeft: 6,
    marginTop: 4,
  },
  chatInputRow: {
    flexDirection: "row",
    padding: 12,
    backgroundColor: COLORS.card,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
  },
  chatInput: {
    flex: 1,
    backgroundColor: COLORS.background,
    borderRadius: 24,
    paddingHorizontal: 16,
    paddingVertical: 10,
    fontSize: 15,
    color: COLORS.text,
  },
  sendBtn: {
    backgroundColor: COLORS.primary,
    justifyContent: "center",
    paddingHorizontal: 18,
    borderRadius: 24,
    marginLeft: 8,
  },
  sendBtnText: { color: "#FFF", fontWeight: "700" },
  profileHeader: { alignItems: "center", marginBottom: 10 },
  bigAvatar: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: COLORS.primaryLight,
    justifyContent: "center",
    alignItems: "center",
    marginBottom: 12,
  },
  bigAvatarText: { fontSize: 34, fontWeight: "800", color: COLORS.primary },
  detailName: { fontSize: 22, fontWeight: "800", color: COLORS.text },
  detailRole: {
    fontSize: 14,
    color: COLORS.primary,
    fontWeight: "600",
    marginTop: 4,
  },
  detailMeta: { fontSize: 13, color: COLORS.textMuted, marginTop: 6 },
  bioText: { fontSize: 14, color: COLORS.textMuted, lineHeight: 21 },
  bookingRow: { marginTop: 20 },
  bookBtn: { padding: 16, borderRadius: 12, alignItems: "center" },
});
