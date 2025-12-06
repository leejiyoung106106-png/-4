import React, { useState, useMemo, useEffect, useRef } from "react";
import { createRoot } from "react-dom/client";
import { GoogleGenAI } from "@google/genai";

// --- Types ---
interface WishItem {
  id: number;
  name: string;
  wish: string;
  timestamp: string;
}

// --- Data Management (Strict JSONBin Strategy) ---

// Provider:
// 1. BIN (JSONBin.io): ONLY provider allowed.

const BIN_URL = "https://api.jsonbin.io/v3/b";
const BIN_PREFIX = "bin:";

// User provided key for stable connection
// Reverted to the key that passed authentication (getting 400 is better than 401)
const PRECONFIGURED_KEY = "$2a$10$c3uOVhnWDs5ZV7mQ9DDgy.isELBRU6KUvMAdzuRkbq9acHyxtrFNG";

const api = {
  // Helper to detect provider from ID
  getProvider: (partyId: string) => {
    if (partyId.startsWith(BIN_PREFIX)) return 'BIN';
    return 'UNKNOWN';
  },

  // Create a new party - STRICTLY JSONBin only.
  createParty: async (customKey?: string): Promise<string> => {
    const key = customKey || PRECONFIGURED_KEY;
    if (!key) throw new Error("系统配置错误：缺少 API Key");

    console.log("Connecting to JSONBin with Key...");
    
    try {
      // JSONBin v3 validation requires a non-blank body.
      // We initialize with a dummy property to ensure it's accepted.
      // The getWishes function handles this by returning [] for non-array records.
      const response = await fetch(BIN_URL, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Master-Key": key,
          "X-Bin-Private": "false", 
          "X-Bin-Name": "Christmas_Wishlist_" + Date.now()
        },
        body: JSON.stringify({ "initial": true }), 
      });

      if (!response.ok) {
        const errText = await response.text();
        console.error("JSONBin Error:", response.status, errText);
        throw new Error(`云端创建失败 (${response.status}): ${errText}`);
      }

      const data = await response.json();
      // Format: bin:ID|KEY
      return `${BIN_PREFIX}${data.metadata.id}|${key}`;
    } catch (e: any) {
      console.error("Create Party Failed", e);
      throw e; 
    }
  },

  getWishes: async (partyId: string): Promise<WishItem[]> => {
    if (!partyId.startsWith(BIN_PREFIX)) return [];
    
    try {
      const [id, key] = partyId.replace(BIN_PREFIX, "").split("|");
      // Read Latest
      const res = await fetch(`${BIN_URL}/${id}/latest`, {
        headers: { "X-Master-Key": key }
      });
      
      if (!res.ok) throw new Error("读取数据失败");
      
      const json = await res.json();
      // If initialized as {"initial": true}, record is an object, so we return []
      // If populated, record is an array of wishes.
      return Array.isArray(json.record) ? json.record : []; 
    } catch (e) {
      console.error("Get wishes failed", e);
      throw e;
    }
  },

  addWish: async (partyId: string, name: string, wish: string): Promise<boolean> => {
    if (!partyId.startsWith(BIN_PREFIX)) return false;

    let currentWishes: WishItem[] = [];
    try {
      currentWishes = await api.getWishes(partyId);
    } catch (e) {
      console.warn("Could not read existing wishes, starting fresh");
    }

    const newWish: WishItem = {
      id: Date.now(),
      name,
      wish,
      timestamp: new Date().toLocaleString(),
    };
    const updatedWishes = [...currentWishes, newWish];

    try {
      const [id, key] = partyId.replace(BIN_PREFIX, "").split("|");
      const res = await fetch(`${BIN_URL}/${id}`, {
        method: "PUT",
        headers: { 
          "Content-Type": "application/json",
          "X-Master-Key": key 
        },
        body: JSON.stringify(updatedWishes),
      });
      return res.ok;
    } catch (e) {
      console.error("Add wish failed", e);
      return false;
    }
  },

  clearWishes: async (partyId: string): Promise<boolean> => {
    if (!partyId.startsWith(BIN_PREFIX)) return false;
    try {
      const [id, key] = partyId.replace(BIN_PREFIX, "").split("|");
      // Reset to a dummy object instead of [] to avoid "Bin cannot be blank" error
      await fetch(`${BIN_URL}/${id}`, { 
          method: "PUT", 
          headers: { "Content-Type": "application/json", "X-Master-Key": key }, 
          body: JSON.stringify({ "empty": true }) 
      });
      return true;
    } catch (e) {
      return false;
    }
  }
};

// --- Components (Snowfall, Bg, Characters) ---
const Snowfall = () => {
  const snowflakes = useMemo(() => Array.from({ length: 50 }).map((_, i) => ({
      id: i, left: Math.random() * 100 + "%", animationDelay: Math.random() * 5 + "s", 
      animationDuration: Math.random() * 3 + 2 + "s", opacity: Math.random(), size: Math.random() * 5 + 2 + "px",
  })), []);
  return (
    <div className="snow-container">{snowflakes.map(f => <div key={f.id} className="snowflake" style={{ left: f.left, animationDelay: f.animationDelay, animationDuration: f.animationDuration, opacity: f.opacity, width: f.size, height: f.size }} />)}<style>{`.snow-container{position:fixed;top:0;left:0;width:100%;height:100%;pointer-events:none;z-index:5;overflow:hidden}.snowflake{position:absolute;top:-10px;background:white;border-radius:50%;filter:blur(1px);animation:fall linear infinite}@keyframes fall{0%{transform:translateY(-10vh) translateX(0)}100%{transform:translateY(110vh) translateX(20px)}}`}</style></div>
  );
};
const ChristmasBackground = () => (
  <div className="christmas-bg"><div className="bg-overlay"></div><style>{`.christmas-bg{position:fixed;top:0;left:0;width:100%;height:100%;z-index:0;background-image:url('https://images.unsplash.com/photo-1544253109-72ee27db57bb?q=80&w=2069&auto=format&fit=crop');background-size:cover;background-position:center;background-repeat:no-repeat}.bg-overlay{position:absolute;top:0;left:0;width:100%;height:100%;background:rgba(0,0,0,0.45)}`}</style></div>
);
const FestiveCharacters = () => (
  <><div className="character snowman">⛄</div><div className="character reindeer">🦌</div><div className="character santa">🎅</div><style>{`.character{position:absolute;font-size:3.5rem;z-index:12;pointer-events:none;filter:drop-shadow(2px 4px 6px rgba(0,0,0,0.4));user-select:none}.snowman{top:-45px;right:20px;animation:bounce 3s infinite ease-in-out;z-index:12}.reindeer{bottom:40px;left:-40px;transform-origin:bottom right;animation:peek 5s infinite ease-in-out;z-index:12}.santa{bottom:-25px;right:-15px;font-size:3rem;animation:sway 4s infinite ease-in-out;z-index:12}@keyframes bounce{0%,100%{transform:translateY(0)}50%{transform:translateY(-10px)}}@keyframes peek{0%,100%{transform:rotate(-10deg) translateX(0)}50%{transform:rotate(0deg) translateX(10px)}}@keyframes sway{0%,100%{transform:rotate(-5deg)}50%{transform:rotate(5deg)}}@media(max-width:600px){.reindeer{left:-10px;font-size:2.5rem;bottom:20px}.santa{right:-5px;font-size:2.5rem;bottom:-20px}.snowman{top:-35px;font-size:2.5rem}}`}</style></>
);

// --- Network Status Indicator ---
const NetworkStatus = ({ provider, onRetry }: { provider: string, onRetry: () => Promise<void> }) => {
  const [loading, setLoading] = useState(false);
  
  const handleRetry = async () => {
    setLoading(true);
    await onRetry();
    setLoading(false);
  };

  const isOnline = provider === 'BIN';

  if (isOnline) {
    return (
      <div className="network-status online">
        <span className="dot"></span> VIP专属云端 (已连接)
        <style>{`
          .network-status { position: fixed; top: 10px; right: 10px; background: rgba(0,0,0,0.6); color: #e040fb; padding: 6px 12px; border-radius: 20px; font-size: 0.8rem; z-index: 100; display: flex; align-items: center; gap: 6px; border: 1px solid #e040fb; font-weight: bold; }
          .dot { width: 8px; height: 8px; background-color: #e040fb; border-radius: 50%; box-shadow: 0 0 8px #e040fb; }
        `}</style>
      </div>
    );
  }

  return (
    <div className="network-status offline">
      <span>🔴 未连接云端</span>
      <button onClick={handleRetry} className="retry-link" disabled={loading}>
        {loading ? "连接中..." : "点击重试"}
      </button>
      <style>{`
        .network-status { position: fixed; top: 10px; right: 10px; background: rgba(0,0,0,0.6); color: #ef5350; padding: 6px 12px; border-radius: 20px; font-size: 0.8rem; z-index: 100; display: flex; align-items: center; gap: 8px; border: 1px solid #ef5350; }
        .retry-link { background: #ef5350; color: white; border: none; border-radius: 4px; padding: 2px 6px; font-size: 0.75rem; cursor: pointer; opacity: 1; transition: opacity 0.2s; }
        .retry-link:disabled { opacity: 0.7; cursor: wait; }
      `}</style>
    </div>
  );
};

// --- Admin Components ---
const AdminLogin = ({ onLogin, onCancel, onChangeParty, onCreateCustom }: { onLogin: () => void, onCancel: () => void, onChangeParty: (id: string) => void, onCreateCustom: (k: string) => Promise<void> }) => {
  const [password, setPassword] = useState("");
  const [manualId, setManualId] = useState("");
  const [customKey, setCustomKey] = useState(PRECONFIGURED_KEY || "");
  const [error, setError] = useState(false);
  const [mode, setMode] = useState<'login' | 'manual' | 'custom'>('login');
  const [isBusy, setIsBusy] = useState(false);

  const handleLogin = (e: React.FormEvent) => {
    e.preventDefault();
    if (password === "admin") { onLogin(); } else { setError(true); }
  };

  const handleCreateClick = async () => {
    if (!customKey) return;
    setIsBusy(true);
    try {
        await onCreateCustom(customKey);
    } catch (e) {
        // Error handled in App
    } finally {
        setIsBusy(false);
    }
  };

  return (
    <div className="admin-login-view">
      {mode === 'login' && (
        <>
          <h2>🔐 组织者验证</h2>
          <p>请输入组织者密码查看许愿清单</p>
          <form onSubmit={handleLogin}>
            <input type="password" value={password} onChange={(e) => { setPassword(e.target.value); setError(false); }} placeholder="Password" className="admin-input" />
            {error && <p className="error-text">密码错误</p>}
            <div className="button-group">
              <button type="button" onClick={onCancel} className="cancel-btn">返回</button>
              <button type="submit" className="login-btn">登录</button>
            </div>
          </form>
          <div className="admin-footer-links">
             <span onClick={() => setMode('manual')}>手动连接</span>
             <span className="divider">|</span>
             <span onClick={() => setMode('custom')}>高级设置 (Key)</span>
          </div>
        </>
      )}

      {mode === 'manual' && (
         <div className="manual-section">
            <h3>🔌 手动连接房间</h3>
            <p>输入之前分享的链接ID</p>
            <input type="text" value={manualId} onChange={(e) => setManualId(e.target.value)} placeholder="bin:xxxx|yyyy..." className="admin-input" />
            <div className="button-group">
               <button onClick={() => setMode('login')} className="cancel-btn">返回</button>
               <button onClick={() => { if(manualId) onChangeParty(manualId); }} className="login-btn">连接</button>
            </div>
         </div>
      )}

      {mode === 'custom' && (
         <div className="custom-section">
            <h3>☁️ 强制重置/新建房间</h3>
            <p className="small-hint">这将使用您配置的 Key 创建全新的许愿池。</p>
            <input type="text" value={customKey} onChange={(e) => setCustomKey(e.target.value)} placeholder="输入 Master Key..." className="admin-input" />
            {customKey === PRECONFIGURED_KEY && <p style={{fontSize:'0.7rem', color:'#69f0ae', marginTop:'-8px', marginBottom:'8px'}}>✔ 已预加载团队专属 Key</p>}
            <div className="button-group">
               <button onClick={() => setMode('login')} className="cancel-btn">返回</button>
               <button onClick={handleCreateClick} className="login-btn" disabled={isBusy || !customKey}>
                 {isBusy ? "正在创建..." : "创建新房间"}
               </button>
            </div>
         </div>
      )}

      <style>{`
        .admin-login-view { text-align: center; }
        .admin-input { margin-bottom: 10px; text-align: center; width: 100%; box-sizing: border-box; }
        .error-text { color: #ffccbc; font-size: 0.9rem; margin-top: -5px; margin-bottom: 10px; }
        .button-group { display: flex; gap: 10px; justify-content: center; margin-top: 10px; }
        .login-btn { background: #f8b229; border: none; padding: 8px 20px; border-radius: 15px; cursor: pointer; font-weight: bold; color: #b71c1c; transition: all 0.3s; }
        .login-btn:disabled { background: #ccc; cursor: wait; color: #666; }
        .cancel-btn { background: rgba(255,255,255,0.2); border: 1px solid white; padding: 8px 20px; border-radius: 15px; cursor: pointer; color: white; }
        .admin-footer-links { margin-top: 20px; font-size: 0.8rem; color: rgba(255,255,255,0.6); }
        .admin-footer-links span { cursor: pointer; text-decoration: underline; }
        .admin-footer-links .divider { margin: 0 10px; text-decoration: none; cursor: default; }
        .small-hint { font-size: 0.75rem; color: #ccc; margin-bottom: 10px; line-height: 1.4; }
      `}</style>
    </div>
  );
};

const AdminDashboard = ({ partyId, onBack }: { partyId: string, onBack: () => void }) => {
  const [wishes, setWishes] = useState<WishItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [newWishIds, setNewWishIds] = useState<Set<number>>(new Set());
  const seenIdsRef = useRef<Set<number>>(new Set());

  const fetchData = async (isRefresh = false) => {
    if (isRefresh) {
        setRefreshing(true);
    } else {
        setLoading(true);
    }

    try {
        const data = await api.getWishes(partyId);
        
        // Calculate new items since last fetch
        const nextNewIds = new Set<number>();
        if (seenIdsRef.current.size > 0) {
            data.forEach(item => {
                if (!seenIdsRef.current.has(item.id)) {
                    nextNewIds.add(item.id);
                }
            });
        }
        data.forEach(item => seenIdsRef.current.add(item.id));
        
        setWishes(data);
        setNewWishIds(nextNewIds);
    } catch (e) {
        alert("获取数据失败，请刷新重试");
    } finally {
        setLoading(false);
        setRefreshing(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, [partyId]);

  const handleRefresh = () => fetchData(true);

  const handleClear = async () => {
    if (confirm("确定要删除所有愿望数据吗？")) {
      await api.clearWishes(partyId);
      seenIdsRef.current.clear(); // Clear memory
      setNewWishIds(new Set());
      fetchData(true);
    }
  };

  return (
    <div className="admin-dashboard">
      <div className="dashboard-top-bar">
         <span className="room-id-display">ID: {partyId.substring(0, 15)}...</span>
      </div>
      <div className="dashboard-header">
        <h2>📋 许愿清单 ({wishes.length})</h2>
        <div className="header-actions">
           <button onClick={handleRefresh} className="refresh-btn" disabled={refreshing}>
             {refreshing ? "刷新中..." : "🔄 刷新"}
           </button>
           <button onClick={handleClear} className="clear-btn">清空</button>
        </div>
      </div>
      
      <div className="wishes-list">
        {loading ? <p className="loading-state">同步数据中...</p> : wishes.length === 0 ? <p className="empty-state">等待大家许愿...</p> : (
          wishes.map((item) => {
            const isNew = newWishIds.has(item.id);
            return (
              <div key={item.id} className={`wish-card-item ${isNew ? 'new-wish' : ''}`}>
                <div className="wish-card-header">
                   <span className="wisher-name">
                     {item.name}
                     {isNew && <span className="new-badge">NEW!</span>}
                   </span>
                   <span className="wish-time">{item.timestamp}</span>
                </div>
                <div className="wish-content">{item.wish}</div>
              </div>
            );
          })
        )}
      </div>
      <button onClick={onBack} className="back-btn">退出后台</button>
      <style>{`
        .dashboard-top-bar { text-align: right; margin-bottom: 5px; }
        .room-id-display { font-size: 0.7rem; color: rgba(255,255,255,0.5); font-family: monospace; background: rgba(0,0,0,0.2); padding: 2px 4px; border-radius: 3px; }
        .header-actions { display: flex; gap: 8px; }
        .refresh-btn { background: #0288d1; border: 1px solid rgba(255,255,255,0.5); color: white; padding: 4px 8px; border-radius: 4px; font-size: 0.8rem; cursor: pointer; transition: all 0.2s; }
        .refresh-btn:disabled { opacity: 0.7; cursor: wait; }
        .clear-btn { background: rgba(200, 0, 0, 0.6); border: 1px solid rgba(255,255,255,0.5); color: white; padding: 4px 8px; border-radius: 4px; font-size: 0.8rem; cursor: pointer; }
        .loading-state { text-align: center; color: #fff; padding: 20px; }
        .wishes-list { display: flex; flex-direction: column; gap: 10px; max-height: 400px; overflow-y: auto; }
        .wish-card-item { background: rgba(255,255,255,0.9); color: #333; padding: 12px; border-radius: 8px; box-shadow: 0 2px 4px rgba(0,0,0,0.1); transition: all 0.3s ease; }
        .wish-card-header { display: flex; justify-content: space-between; margin-bottom: 5px; border-bottom: 1px solid #eee; padding-bottom: 5px; }
        .wisher-name { font-weight: bold; color: #1b5e20; display: flex; align-items: center; }
        .wish-time { font-size: 0.75rem; color: #666; }
        .wish-content { font-size: 0.95rem; white-space: pre-wrap; }
        .empty-state { text-align: center; color: rgba(255,255,255,0.8); font-style: italic; }
        
        .new-wish { border: 2px solid #f8b229; background: #fff; animation: pulseNew 2s infinite; }
        .new-badge { background: #ff5252; color: white; font-size: 0.6rem; padding: 2px 6px; border-radius: 10px; margin-left: 8px; font-weight: bold; animation: bounceBadge 1s infinite; }
        @keyframes pulseNew { 0% { box-shadow: 0 0 0 0 rgba(248, 178, 41, 0.7); } 70% { box-shadow: 0 0 0 10px rgba(248, 178, 41, 0); } 100% { box-shadow: 0 0 0 0 rgba(248, 178, 41, 0); } }
        @keyframes bounceBadge { 0%, 100% { transform: scale(1); } 50% { transform: scale(1.1); } }
      `}</style>
    </div>
  );
};

// --- Share Link Component ---
const ShareLink = ({ partyId, onRetry }: { partyId: string, onRetry: () => Promise<void> }) => {
  const [copied, setCopied] = useState(false);
  const isOnline = partyId.startsWith("bin:");

  const getShareUrl = () => {
    try {
      const currentUrl = new URL(window.location.href);
      currentUrl.searchParams.set("party", partyId);
      return currentUrl.toString();
    } catch (e) { return window.location.href; }
  };
  const shareUrl = getShareUrl();
  const handleCopy = () => { navigator.clipboard.writeText(shareUrl).then(() => { setCopied(true); setTimeout(() => setCopied(false), 2000); }); };

  if (!isOnline) {
    return (
      <div className="share-section error-mode">
        <p className="share-hint">⚠️ <strong>云端连接断开</strong></p>
        <p className="local-hint">请点击右上角按钮进行重连。</p>
        <style>{`.error-mode{background:rgba(183,28,28,0.8)!important;border:1px solid #ef5350!important}.local-hint{margin:5px 0;font-size:0.85rem;color:#ffcdd2}`}</style>
      </div>
    );
  }

  return (
    <div className="share-section">
      <p className="share-hint">🔗 分享给小伙伴 (VIP云端已连接)：</p>
      <div className="share-box">
        <input type="text" readOnly value={shareUrl} className="share-input" />
        <button onClick={handleCopy} className="copy-btn">{copied ? "已复制!" : "复制链接"}</button>
      </div>
      <style>{`
        .share-section { background: rgba(0,0,0,0.3); border-radius: 8px; padding: 10px; margin-bottom: 20px; border: 1px solid rgba(255,255,255,0.2); }
        .share-hint { margin: 0 0 5px 0; font-size: 0.85rem; color: #f8b229; }
        .share-box { display: flex; gap: 5px; }
        .share-input { flex: 1; padding: 6px; font-size: 0.8rem; background: rgba(255,255,255,0.8); border: none; border-radius: 4px; color: #333; text-overflow: ellipsis; }
        .copy-btn { background: #1976d2; color: white; border: none; border-radius: 4px; padding: 0 10px; cursor: pointer; font-size: 0.8rem; font-weight: bold; }
        .copy-btn:hover { background: #1565c0; }
      `}</style>
    </div>
  );
};

// --- Main App Component ---
function App() {
  const [name, setName] = useState("");
  const [wish, setWish] = useState("");
  const [view, setView] = useState<"loading" | "form" | "success" | "adminLogin" | "adminDashboard">("loading");
  const [partyId, setPartyId] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const initRef = useRef(false);

  const updateUrl = (id: string) => {
    if (window.location.protocol !== "blob:") {
      const newUrl = `${window.location.pathname}?party=${id}`;
      try { window.history.replaceState({ path: newUrl }, "", newUrl); } catch (e) { }
    }
  };

  const initParty = async () => {
    setView("loading");
    const params = new URLSearchParams(window.location.search);
    const urlId = params.get("party");
    const storedId = localStorage.getItem("current_party_id");

    if (urlId && urlId.startsWith("bin:")) {
        setPartyId(urlId);
        localStorage.setItem("current_party_id", urlId);
        setView("form");
        return;
    }
    
    // If we have a stored bin ID, try to use it
    if (storedId && storedId.startsWith("bin:")) {
        setPartyId(storedId);
        updateUrl(storedId);
        setView("form");
        return;
    }

    // Otherwise, create a new one
    try {
        const newId = await api.createParty();
        setPartyId(newId);
        localStorage.setItem("current_party_id", newId);
        updateUrl(newId);
        setView("form");
    } catch (e) {
        console.error("Init failed", e);
        // Show form but without party ID, triggers offline state in UI
        setPartyId("offline"); 
        setView("form");
    }
  };

  const handleRetryConnection = async () => {
    try {
        const newId = await api.createParty();
        setPartyId(newId);
        localStorage.setItem("current_party_id", newId);
        updateUrl(newId);
        alert("连接成功！云端已就绪。");
    } catch (e: any) {
        alert("连接失败: " + e.message);
    }
  };
  
  const handleManualSwitch = (id: string) => {
    setPartyId(id);
    localStorage.setItem("current_party_id", id);
    updateUrl(id);
    setView("form"); // Go back to form first to verify load
    setTimeout(() => setView("adminDashboard"), 500); // Or straight to dashboard
  };

  const handleCreateCustom = async (key: string) => {
    try {
      const newId = await api.createParty(key);
      setPartyId(newId);
      localStorage.setItem("current_party_id", newId);
      updateUrl(newId);
      alert("自定义房间创建成功！");
      setView("adminDashboard");
    } catch(e: any) {
      alert("创建失败: " + e.message);
    }
  };

  useEffect(() => {
    if (initRef.current) return;
    initRef.current = true;
    initParty();
  }, []);

  const playSuccessSound = () => {
    try {
      const audio = new Audio("https://assets.mixkit.co/active_storage/sfx/2601/2601-preview.mp3");
      audio.volume = 0.5;
      audio.play().catch(e => console.log(e));
    } catch (e) { }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!partyId || !partyId.startsWith("bin:")) {
        alert("请先连接到云端 (点击右上角重试)");
        return;
    }

    if (name.trim() && wish.trim()) {
      setIsSubmitting(true);
      const success = await api.addWish(partyId, name, wish);
      setIsSubmitting(false);
      if (success) {
        playSuccessSound();
        setView("success");
      } else {
        alert("提交失败，请检查网络");
      }
    }
  };

  const handleReset = () => { setName(""); setWish(""); setView("form"); };
  const renderContent = () => {
    switch (view) {
      case "loading": return <div className="loading-screen">正在连接许愿池...</div>;
      case "adminLogin": return <AdminLogin onLogin={() => setView("adminDashboard")} onCancel={() => setView("form")} onChangeParty={handleManualSwitch} onCreateCustom={handleCreateCustom} />;
      case "adminDashboard": return partyId ? <AdminDashboard partyId={partyId} onBack={() => setView("form")} /> : null;
      case "success": return (
          <div className="success-message">
            <div className="success-icon">✨</div>
            <h2>许愿成功!</h2>
            <p>你的愿望已经保存。</p>
            <p className="wish-summary"><strong>{name}</strong> 想要: <br/> "{wish}"</p>
            <button onClick={handleReset} className="reset-btn">再许一个愿?
            </button>
          </div>
        );
      case "form": default: return (
          <form onSubmit={handleSubmit} className="wish-form">
            <ShareLink partyId={partyId || ""} onRetry={handleRetryConnection} />
            <div className="form-group">
              <label htmlFor="name">请为自己起一个超牛逼的名字</label>
              <input type="text" id="name" placeholder="例如：全宇宙最帅的圣诞老人" value={name} onChange={(e) => setName(e.target.value)} required />
            </div>
            <div className="form-group">
              <label htmlFor="wish">你的圣诞愿望 (Wish)</label>
              <textarea id="wish" rows={4} placeholder="我想要..." value={wish} onChange={(e) => setWish(e.target.value)} required />
              <div className="wish-tips">
                <p className="budget-alert">💰 预算范围：50-100元以内</p>
                <div className="tips-content">
                  <p className="tip-item bad"><span>❌ 错误示范：</span>我想要一个xx鼠标</p>
                  <p className="tip-item good"><span>✅ 正确示范：</span>我想要一个办公神器，最好是静音的鼠标。</p>
                  <p className="tip-item good"><span>✅ 正确示范：</span>冬天脚冷，想要个暖脚的暖风机。</p>
                </div>
              </div>
            </div>
            <button type="submit" className="submit-btn" disabled={isSubmitting}>{isSubmitting ? "正在保存..." : "🎅 提交心愿"}</button>
          </form>
        );
    }
  };

  const provider = (partyId && api.getProvider(partyId)) || 'UNKNOWN';

  return (
    <div className="app-container">
      <ChristmasBackground />
      <Snowfall />
      <NetworkStatus provider={provider} onRetry={handleRetryConnection} />
      <div className="content-wrapper">
        <div className="relative-container">
          <FestiveCharacters />
          <div className="card">
            <div className="card-header">
              <h1 className="title">🎄 你许愿，我买单 🎁</h1>
              {view === 'adminDashboard' ? <p className="subtitle">组织者秘密基地</p> : <p className="subtitle">写下你的心愿，等待惊喜降临</p>}
            </div>
            <div className="card-body">{renderContent()}</div>
          </div>
        </div>
        {view === 'form' && <div className="footer-admin"><button onClick={() => setView("adminLogin")} className="admin-link">🎅 组织者入口</button></div>}
      </div>
      <style>{`
        * { box-sizing: border-box; }
        body, html { margin: 0; padding: 0; font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif; height: 100%; width: 100%; }
        .app-container { min-height: 100vh; width: 100%; display: flex; align-items: center; justify-content: center; position: relative; }
        .content-wrapper { z-index: 10; width: 100%; padding: 20px; display: flex; flex-direction: column; align-items: center; }
        .relative-container { position: relative; width: 100%; max-width: 550px; }
        .card { width: 100%; background: rgba(255, 255, 255, 0.15); backdrop-filter: blur(12px); -webkit-backdrop-filter: blur(12px); border-radius: 20px; border: 1px solid rgba(255, 255, 255, 0.3); box-shadow: 0 8px 32px 0 rgba(0, 0, 0, 0.5); overflow: hidden; color: white; animation: slideIn 0.8s ease-out; display: flex; flex-direction: column; max-height: 90vh; }
        @keyframes slideIn { from { transform: translateY(30px); opacity: 0; } to { transform: translateY(0); opacity: 1; } }
        .card-header { background: rgba(27, 94, 32, 0.85); padding: 20px; text-align: center; border-bottom: 3px solid #f8b229; flex-shrink: 0; }
        .title { margin: 0; font-size: 1.8rem; color: #fff; text-shadow: 2px 2px 4px rgba(0,0,0,0.5); }
        .subtitle { margin: 10px 0 0; font-size: 0.9rem; opacity: 0.95; color: #ffeb3b; }
        .card-body { padding: 30px; overflow-y: auto; flex-grow: 1; }
        .form-group { margin-bottom: 20px; }
        label { display: block; margin-bottom: 8px; font-weight: bold; font-size: 0.95rem; color: #f8b229; text-shadow: 1px 1px 2px rgba(0,0,0,0.8); }
        input, textarea { width: 100%; padding: 12px; border-radius: 8px; border: 2px solid rgba(255,255,255,0.4); background: rgba(255, 255, 255, 0.9); font-size: 1rem; transition: all 0.3s ease; color: #333; }
        input:focus, textarea:focus { outline: none; border-color: #f8b229; box-shadow: 0 0 15px rgba(248, 178, 41, 0.6); background: #fff; }
        .wish-tips { margin-top: 12px; background: rgba(0, 0, 0, 0.5); border-radius: 8px; padding: 12px; font-size: 0.85rem; line-height: 1.4; border: 1px solid rgba(255, 255, 255, 0.2); }
        .budget-alert { margin: 0 0 8px 0; color: #f8b229; font-weight: bold; font-size: 0.95rem; padding-bottom: 8px; border-bottom: 1px dashed rgba(255, 255, 255, 0.3); }
        .tips-content { display: flex; flex-direction: column; gap: 6px; }
        .tip-item { margin: 0; color: #eee; }
        .tip-item span { font-weight: bold; margin-right: 4px; }
        .tip-item.bad span { color: #ff8a80; }
        .tip-item.good span { color: #a5d6a7; }
        .submit-btn { width: 100%; padding: 14px; background: linear-gradient(45deg, #2e7d32, #43a047); color: white; border: 2px solid #fff; border-radius: 50px; font-size: 1.1rem; font-weight: bold; cursor: pointer; transition: transform 0.2s, box-shadow 0.2s; text-shadow: 1px 1px 2px rgba(0,0,0,0.2); box-shadow: 0 4px 15px rgba(46, 125, 50, 0.5); margin-top: 10px; }
        .submit-btn:hover { transform: translateY(-2px); box-shadow: 0 6px 20px rgba(46, 125, 50, 0.7); background: linear-gradient(45deg, #1b5e20, #2e7d32); }
        .submit-btn:disabled { background: #666; cursor: not-allowed; }
        .success-message { text-align: center; animation: popIn 0.5s ease-out; }
        @keyframes popIn { from { transform: scale(0.8); opacity: 0; } to { transform: scale(1); opacity: 1; } }
        .success-icon { font-size: 3rem; margin-bottom: 10px; }
        .wish-summary { background: rgba(0, 0, 0, 0.3); padding: 15px; border-radius: 8px; font-style: italic; margin: 20px 0; border: 1px dashed rgba(255,255,255,0.5); }
        .reset-btn, .back-btn { background: white; border: none; color: #1b5e20; padding: 10px 20px; border-radius: 20px; cursor: pointer; font-weight: bold; transition: all 0.3s; box-shadow: 0 2px 5px rgba(0,0,0,0.2); }
        .back-btn { margin-top: 20px; width: 100%; }
        .reset-btn:hover, .back-btn:hover { background: #f8b229; color: #333; }
        .footer-admin { margin-top: 20px; opacity: 0.6; transition: opacity 0.3s; }
        .footer-admin:hover { opacity: 1; }
        .admin-link { background: none; border: none; color: rgba(255,255,255,0.7); font-size: 0.8rem; cursor: pointer; text-decoration: underline; }
      `}</style>
    </div>
  );
}

const rootElement = document.getElementById("root");
if (rootElement) {
  const root = createRoot(rootElement);
  root.render(<App />);
}
