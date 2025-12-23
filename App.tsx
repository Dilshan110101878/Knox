
import React, { useState, useEffect, useRef } from 'react';
import { 
  Send, Paperclip, Mic, Image as ImageIcon, Terminal, Sparkles, Zap, Globe, 
  FileText, X, Phone, Settings as SettingsIcon, Menu, Music, Mic2, Code2, 
  Camera, LayoutDashboard, User as UserIcon, MessageSquare, ShieldAlert, Mail, ShieldCheck,
  Sun, Volume2, Bell, Lightbulb, UserCheck, Sliders, Languages
} from 'lucide-react';
import Sidebar from './components/Sidebar';
import MarkdownRenderer from './components/MarkdownRenderer';
import LiveOverlay from './components/LiveOverlay';
import SignupPage from './components/SignupPage';
import { ChatSession, Message, FileAttachment, User } from './types';
import { generateTitle, chatStream, generateImage, ModelConfig } from './services/gemini';
import { motion, AnimatePresence } from 'framer-motion';

const App: React.FC = () => {
  const [user, setUser] = useState<User | null>(() => {
    const saved = localStorage.getItem('knox_active_user');
    return saved ? JSON.parse(saved) : null;
  });
  const [sessions, setSessions] = useState<ChatSession[]>([]);
  const [currentSessionId, setCurrentSessionId] = useState<string | null>(null);
  const [isSidebarOpen, setIsSidebarOpen] = useState(true);
  const [inputText, setInputText] = useState('');
  const [isStreaming, setIsStreaming] = useState(false);
  const [isLiveOpen, setIsLiveOpen] = useState(false);
  const [attachments, setAttachments] = useState<FileAttachment[]>([]);
  const [isAdvancedMode, setIsAdvancedMode] = useState(() => localStorage.getItem('knox_advanced') === 'true');
  const [showHelp, setShowHelp] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [showProfile, setShowProfile] = useState(false);
  const [isDarkMode, setIsDarkMode] = useState(true);
  const [activeTool, setActiveTool] = useState<'chat' | 'image' | 'song' | 'hacking' | 'lyrics'>('chat');
  const [generatedImg, setGeneratedImg] = useState<string | null>(null);
  const [deviceFeedback, setDeviceFeedback] = useState<string | null>(null);
  const [chatLanguage, setChatLanguage] = useState<'English' | 'Sinhala'>('English');
  const [modelConfig, setModelConfig] = useState<ModelConfig>({ temperature: 1, topK: 40, topP: 0.95 });
  
  const currentSession = sessions.find(s => s.id === currentSessionId);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', isDarkMode);
  }, [isDarkMode]);

  useEffect(() => {
    localStorage.setItem('knox_advanced', isAdvancedMode.toString());
  }, [isAdvancedMode]);

  useEffect(() => {
    if (!user) return;
    const saved = localStorage.getItem(`knox_sessions_${user.username}`);
    if (saved) {
      const parsed = JSON.parse(saved);
      setSessions(parsed);
      if (parsed.length > 0) setCurrentSessionId(parsed[0].id);
    } else if (sessions.length === 0) {
      createNewChat();
    }
  }, [user]);

  useEffect(() => {
    if (user && sessions.length > 0) {
      localStorage.setItem(`knox_sessions_${user.username}`, JSON.stringify(sessions));
    }
  }, [sessions, user]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [sessions, currentSessionId, isStreaming]);

  const handleDeviceControl = (call: any) => {
    const { action, value } = call.args;
    setDeviceFeedback(`${action.toUpperCase()}: ${value}`);
    
    if (action === 'send_notification') {
      if ("Notification" in window && Notification.permission === "granted") {
        new Notification("Knox AI", { body: value });
      } else if ("Notification" in window) {
        Notification.requestPermission();
      }
    } else if (action === 'set_brightness') {
      const overlay = document.getElementById('brightness-overlay') || document.createElement('div');
      overlay.id = 'brightness-overlay';
      overlay.className = 'fixed inset-0 pointer-events-none z-[999] transition-opacity duration-500';
      overlay.style.backgroundColor = 'black';
      overlay.style.opacity = (1 - (parseInt(value) / 100)).toString();
      if (!document.getElementById('brightness-overlay')) document.body.appendChild(overlay);
    } else if (action === 'toggle_flashlight') {
      const flash = document.getElementById('flashlight-overlay') || document.createElement('div');
      flash.id = 'flashlight-overlay';
      flash.className = `fixed inset-0 pointer-events-none z-[998] bg-white transition-opacity ${value === 'on' ? 'opacity-30' : 'opacity-0'}`;
      if (!document.getElementById('flashlight-overlay')) document.body.appendChild(flash);
    }
    
    setTimeout(() => setDeviceFeedback(null), 3000);
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files) return;

    Array.from(files).forEach(file => {
      const reader = new FileReader();
      reader.onload = (ev) => {
        const data = ev.target?.result as string;
        setAttachments(prev => [...prev, {
          name: file.name,
          type: file.type,
          data: data,
          previewUrl: file.type.startsWith('image/') ? data : undefined
        }]);
      };
      reader.readAsDataURL(file);
    });
  };

  const handleAuth = (u: User) => {
    setUser(u);
    localStorage.setItem('knox_active_user', JSON.stringify(u));
  };

  const handleLogout = () => {
    setUser(null);
    localStorage.removeItem('knox_active_user');
  };

  const createNewChat = () => {
    const newId = crypto.randomUUID();
    const newSession: ChatSession = { id: newId, title: 'New Intel', messages: [], updatedAt: Date.now() };
    setSessions(prev => [newSession, ...prev]);
    setCurrentSessionId(newId);
    setActiveTool('chat');
  };

  const handleSendMessage = async () => {
    if (!user || (!inputText.trim() && attachments.length === 0) || isStreaming || !currentSessionId) return;

    if (activeTool === 'image') {
      setIsStreaming(true);
      const url = await generateImage(inputText);
      setGeneratedImg(url);
      setIsStreaming(false);
      setInputText('');
      return;
    }

    const firstMsgText = inputText.trim();
    const userMessage: Message = {
      id: crypto.randomUUID(), role: 'user', content: inputText, timestamp: Date.now(),
      parts: [
        { text: inputText },
        ...attachments.map(a => ({ inlineData: { mimeType: a.type, data: a.data } }))
      ]
    };

    const isFirst = (currentSession?.messages?.length || 0) === 0;
    setSessions(prev => prev.map(s => s.id === currentSessionId ? {
      ...s, title: isFirst ? firstMsgText.slice(0, 30) : s.title, messages: [...s.messages, userMessage]
    } : s));

    setInputText('');
    setAttachments([]);
    setIsStreaming(true);

    const botMsg: Message = { id: crypto.randomUUID(), role: 'model', content: '', timestamp: Date.now() };
    setSessions(prev => prev.map(s => s.id === currentSessionId ? { ...s, messages: [...s.messages, botMsg] } : s));

    try {
      let full = '';
      await chatStream(
        isAdvancedMode ? 'gemini-3-pro-preview' : 'gemini-3-flash-preview',
        [...(currentSession?.messages || []), userMessage],
        (chunk) => {
          full += chunk;
          setSessions(prev => prev.map(s => s.id === currentSessionId ? {
            ...s, messages: s.messages.map(m => m.id === botMsg.id ? { ...m, content: full } : m)
          } : s));
        },
        handleDeviceControl,
        activeTool,
        chatLanguage,
        modelConfig
      );
    } catch (e) { console.error(e); } finally { setIsStreaming(false); }
  };

  if (!user) return <SignupPage onAuth={handleAuth} />;

  return (
    <div className="flex h-screen bg-[#0a0a0b] overflow-hidden text-[#e3e3e3] font-sans selection:bg-green-500/30">
      <Sidebar 
        sessions={sessions} currentSessionId={currentSessionId} isOpen={isSidebarOpen}
        onToggle={() => setIsSidebarOpen(!isSidebarOpen)} onNewChat={createNewChat}
        onSelectChat={(id) => {setCurrentSessionId(id); setActiveTool('chat');}}
        onDeleteChat={(id) => { setSessions(prev => prev.filter(s => s.id !== id)); if(currentSessionId === id) setCurrentSessionId(null); }}
        isDarkMode={isDarkMode} onToggleDarkMode={() => setIsDarkMode(!isDarkMode)}
        isAdvancedMode={isAdvancedMode} onToggleAdvancedMode={() => setIsAdvancedMode(!isAdvancedMode)}
        onLogout={handleLogout} onShowHelp={() => setShowHelp(true)} onShowSettings={() => setShowSettings(true)}
      />

      <main className="flex-1 flex flex-col relative">
        <header className="h-16 flex items-center justify-between px-6 border-b border-gray-800 bg-[#0a0a0b]/80 backdrop-blur-md z-20">
          <div className="flex items-center gap-4">
            {!isSidebarOpen && <button onClick={() => setIsSidebarOpen(true)} className="p-2 hover:bg-gray-800 rounded-lg"><Menu size={20}/></button>}
            <div className="flex items-center gap-2">
              <Terminal className="text-green-500" size={24}/>
              <span className="google-sans text-xl font-bold tracking-tight">KNOX</span>
              {isAdvancedMode && <span className="bg-green-500/10 text-green-500 text-[10px] px-2 py-0.5 rounded border border-green-500/20 font-bold uppercase tracking-widest animate-pulse">Advanced V2.1</span>}
            </div>
          </div>
          
          <div className="flex items-center gap-4">
            <div className="hidden sm:flex items-center gap-2 bg-gray-900 px-3 py-1 rounded-full border border-gray-800">
              <Languages size={14} className="text-green-500"/>
              <select 
                value={chatLanguage} 
                onChange={(e) => setChatLanguage(e.target.value as any)}
                className="bg-transparent text-[10px] font-bold outline-none uppercase tracking-widest"
              >
                <option value="English">English</option>
                <option value="Sinhala">Sinhala</option>
              </select>
            </div>

            <AnimatePresence>
              {deviceFeedback && (
                <motion.div initial={{opacity:0, x:20}} animate={{opacity:1, x:0}} exit={{opacity:0}} className="bg-green-500/10 border border-green-500/30 px-3 py-1 rounded-full text-[10px] font-mono text-green-400 flex items-center gap-2">
                  <ShieldCheck size={12}/> {deviceFeedback}
                </motion.div>
              )}
            </AnimatePresence>
            
            {isAdvancedMode && (
              <div className="hidden lg:flex bg-gray-900/50 p-1 rounded-2xl border border-gray-800">
                {[
                  { id: 'chat', icon: <MessageSquare size={16}/>, label: 'Core' },
                  { id: 'hacking', icon: <ShieldAlert size={16}/>, label: 'Hacking' },
                  { id: 'image', icon: <Camera size={16}/>, label: 'Artist' },
                  { id: 'song', icon: <Music size={16}/>, label: 'Songs' },
                  { id: 'lyrics', icon: <Code2 size={16}/>, label: 'Lyrics' }
                ].map(tool => (
                  <button key={tool.id} onClick={() => setActiveTool(tool.id as any)} className={`px-3 py-1.5 rounded-xl flex items-center gap-2 text-xs font-bold transition-all ${activeTool === tool.id ? 'bg-green-600 text-white shadow-lg shadow-green-500/20' : 'text-gray-500 hover:text-white'}`}>
                    {tool.icon} <span>{tool.label}</span>
                  </button>
                ))}
              </div>
            )}
            <button onClick={() => setIsLiveOpen(true)} className="flex items-center gap-2 px-5 py-2 bg-green-500 hover:bg-green-600 rounded-full text-black text-xs font-bold transition-all shadow-lg shadow-green-500/20">
              <Zap size={14} fill="currentColor"/> LIVE
            </button>
            <button onClick={() => setShowProfile(true)} className="w-10 h-10 bg-gray-900 border border-gray-800 rounded-full flex items-center justify-center hover:border-green-500 transition-all group">
              <UserIcon size={20} className="text-gray-500 group-hover:text-green-500"/>
            </button>
          </div>
        </header>

        <div className="flex-1 overflow-y-auto no-scrollbar pt-8 pb-32">
          {activeTool === 'image' && generatedImg && (
            <div className="max-w-2xl mx-auto mb-10 animate-in fade-in zoom-in duration-700">
              <div className="relative group rounded-[32px] overflow-hidden border border-gray-800 shadow-2xl">
                <img src={generatedImg} className="w-full" alt="AI Asset"/>
                <div className="absolute inset-0 bg-black/60 opacity-0 group-hover:opacity-100 flex items-center justify-center transition-all backdrop-blur-sm">
                  <button onClick={() => {const link = document.createElement('a'); link.href=generatedImg; link.download='knox-gen.png'; link.click();}} className="bg-green-500 text-black px-8 py-3 rounded-full font-bold hover:scale-105 transition-all">Download Neural Asset</button>
                </div>
              </div>
            </div>
          )}

          {(currentSession?.messages?.length || 0) === 0 ? (
            <div className="h-full flex flex-col items-center justify-center p-6 text-center">
              <motion.div initial={{scale:0.5, opacity:0}} animate={{scale:1, opacity:1}} className="mb-12 relative">
                <div className="absolute inset-0 bg-green-500/10 blur-[120px] rounded-full scale-150 animate-pulse"></div>
                <h2 className="google-sans text-5xl font-bold bg-gradient-to-r from-green-400 via-emerald-500 to-teal-400 bg-clip-text text-transparent relative leading-tight">Welcome Operator. <br/>Select Protocol Language.</h2>
              </motion.div>
              
              <div className="flex gap-4 mb-16">
                 <button onClick={() => setChatLanguage('English')} className={`px-8 py-4 rounded-3xl border-2 font-bold transition-all ${chatLanguage === 'English' ? 'border-green-500 bg-green-500/10 text-white' : 'border-gray-800 text-gray-500 hover:border-gray-600'}`}>ENGLISH CORE</button>
                 <button onClick={() => setChatLanguage('Sinhala')} className={`px-8 py-4 rounded-3xl border-2 font-bold transition-all ${chatLanguage === 'Sinhala' ? 'border-green-500 bg-green-500/10 text-white' : 'border-gray-800 text-gray-500 hover:border-gray-600'}`}>සිංහල Core</button>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 max-w-5xl w-full">
                {[
                  { icon: <ShieldAlert className="text-red-500"/>, title: "Pentest Log", prompt: "Explain SQL injection with a secure lab example", tool: 'hacking' },
                  { icon: <Music className="text-pink-500"/>, title: "Lyrical Engine", prompt: "Write a drill rap about cybersecurity", tool: 'lyrics' },
                  { icon: <Camera className="text-blue-500"/>, title: "Visual Synth", prompt: "Cyberpunk matrix rain falling on a laptop", tool: 'image' },
                  { icon: <Bell className="text-orange-500"/>, title: "Device Hook", prompt: "Send a notification to my device 'System ready'", tool: 'chat' }
                ].map((item, i) => (
                  <button key={i} onClick={() => {setInputText(item.prompt); setActiveTool(item.tool as any);}} className="p-6 bg-[#161718]/40 hover:bg-gray-800 border border-gray-800 hover:border-green-500/40 rounded-[32px] text-left transition-all group">
                    <div className="mb-4 w-12 h-12 bg-black border border-gray-800 rounded-2xl flex items-center justify-center group-hover:border-green-500/20">{item.icon}</div>
                    <div className="font-bold text-white mb-1">{item.title}</div>
                    <div className="text-gray-500 text-[10px] uppercase tracking-wider">{item.prompt}</div>
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <div className="max-w-3xl mx-auto px-4 space-y-12 pb-24">
              {currentSession?.messages.map((msg) => (
                <div key={msg.id} className={`flex gap-5 ${msg.role === 'user' ? 'flex-row-reverse' : ''}`}>
                  <div className={`w-10 h-10 rounded-2xl shrink-0 flex items-center justify-center ${msg.role === 'user' ? 'bg-gray-800' : 'bg-black border border-green-500/30'}`}>
                    {msg.role === 'user' ? <UserCheck size={20} className="text-gray-400"/> : <Terminal size={20} className="text-green-500"/>}
                  </div>
                  <div className={`flex flex-col max-w-[85%] ${msg.role === 'user' ? 'items-end' : ''}`}>
                    <div className={`px-6 py-4 rounded-[28px] ${msg.role === 'user' ? 'bg-[#1e1f20] text-white shadow-xl rounded-tr-none' : 'bg-transparent border border-gray-800 rounded-tl-none'}`}>
                      <MarkdownRenderer content={msg.content} />
                    </div>
                    <span className="text-[9px] text-gray-600 mt-2 font-mono uppercase tracking-[0.2em]">{new Date(msg.timestamp).toLocaleTimeString()} // LOG_ID_{msg.id.slice(0,5)}</span>
                  </div>
                </div>
              ))}
              {isStreaming && (
                <div className="flex gap-5 animate-pulse">
                  <div className="w-10 h-10 rounded-2xl bg-black border border-green-500/30 flex items-center justify-center"><Terminal size={20} className="text-green-500"/></div>
                  <div className="w-24 h-10 bg-gray-900 border border-gray-800 rounded-2xl"></div>
                </div>
              )}
              <div ref={messagesEndRef} />
            </div>
          )}
        </div>

        <div className="absolute bottom-0 left-0 right-0 p-8 bg-gradient-to-t from-[#0a0a0b] via-[#0a0a0b] to-transparent pointer-events-none">
          <div className="max-w-3xl mx-auto pointer-events-auto">
            {attachments.length > 0 && (
              <div className="flex flex-wrap gap-3 mb-4">
                {attachments.map((file, i) => (
                  <div key={i} className="relative group w-20 h-20 rounded-xl overflow-hidden border border-gray-800 bg-gray-900">
                    {file.previewUrl ? <img src={file.previewUrl} className="w-full h-full object-cover"/> : <div className="flex items-center justify-center h-full text-[10px] text-center p-1">{file.name}</div>}
                    <button onClick={() => setAttachments(prev => prev.filter((_, idx) => idx !== i))} className="absolute top-1 right-1 p-1 bg-black/60 rounded-full hover:bg-red-500 transition-colors"><X size={12}/></button>
                  </div>
                ))}
              </div>
            )}
            <div className="relative flex items-end gap-2 p-3 bg-[#161718]/80 backdrop-blur-xl border border-gray-800 rounded-[36px] focus-within:border-green-500/40 shadow-2xl transition-all">
              <div className="flex items-center pb-1">
                <button onClick={() => fileInputRef.current?.click()} className="p-3 hover:bg-gray-800 rounded-full text-gray-500 hover:text-white transition-colors"><Paperclip size={20}/></button>
                <button onClick={() => setActiveTool(activeTool === 'image' ? 'chat' : 'image')} className={`p-3 rounded-full transition-colors ${activeTool === 'image' ? 'bg-green-500 text-black' : 'text-gray-500 hover:bg-gray-800'}`}><ImageIcon size={20}/></button>
              </div>
              <textarea 
                value={inputText} onChange={e => setInputText(e.target.value)} placeholder={activeTool === 'image' ? "Neural synthesis prompt..." : "Execute command..."}
                rows={1} className="flex-1 max-h-48 py-4 bg-transparent outline-none resize-none text-white text-sm placeholder:text-gray-600"
                onKeyDown={e => {if(e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); handleSendMessage(); }}}
              />
              <button onClick={handleSendMessage} disabled={isStreaming} className={`p-4 rounded-[20px] transition-all ${isStreaming ? 'opacity-30' : 'bg-green-600 hover:bg-green-700 shadow-xl shadow-green-900/30'}`}>
                <Send size={20} className="text-white"/>
              </button>
            </div>
            <input type="file" ref={fileInputRef} multiple accept="image/*,.pdf,.txt" className="hidden" onChange={handleFileUpload}/>
            <div className="flex justify-center gap-4 mt-6">
              <span className="text-[8px] text-gray-600 uppercase tracking-[0.3em]">SECURE_LINK: ACTIVE</span>
              <span className="text-[8px] text-gray-600 uppercase tracking-[0.3em]">ENCRYPTION: AES-256</span>
              <span className="text-[8px] text-gray-600 uppercase tracking-[0.3em]">MODEL: {isAdvancedMode ? 'PRO' : 'FLASH'}</span>
            </div>
          </div>
        </div>
      </main>

      <AnimatePresence>
        {showSettings && (
          <motion.div initial={{opacity:0}} animate={{opacity:1}} exit={{opacity:0}} className="fixed inset-0 z-[220] flex items-center justify-center p-4 bg-black/80 backdrop-blur-md">
             <motion.div initial={{scale:0.9}} animate={{scale:1}} className="w-full max-w-lg bg-[#161718] border border-gray-800 p-10 rounded-[48px] shadow-2xl">
                <div className="flex justify-between items-center mb-10">
                   <h3 className="text-xl font-bold flex items-center gap-3"><Sliders className="text-green-500"/> Model Config</h3>
                   <button onClick={() => setShowSettings(false)} className="p-2 hover:bg-gray-800 rounded-full"><X/></button>
                </div>
                
                <div className="space-y-8">
                  <div>
                    <div className="flex justify-between mb-4">
                      <label className="text-xs font-bold text-gray-400 uppercase tracking-widest">Temperature</label>
                      <span className="text-xs text-green-500 font-mono">{modelConfig.temperature}</span>
                    </div>
                    <input type="range" min="0" max="2" step="0.1" value={modelConfig.temperature} onChange={(e) => setModelConfig({...modelConfig, temperature: parseFloat(e.target.value)})} className="w-full h-1 bg-gray-800 rounded-lg appearance-none cursor-pointer accent-green-500"/>
                  </div>

                  <div>
                    <div className="flex justify-between mb-4">
                      <label className="text-xs font-bold text-gray-400 uppercase tracking-widest">Top K</label>
                      <span className="text-xs text-green-500 font-mono">{modelConfig.topK}</span>
                    </div>
                    <input type="range" min="1" max="100" step="1" value={modelConfig.topK} onChange={(e) => setModelConfig({...modelConfig, topK: parseInt(e.target.value)})} className="w-full h-1 bg-gray-800 rounded-lg appearance-none cursor-pointer accent-green-500"/>
                  </div>

                  <div>
                    <div className="flex justify-between mb-4">
                      <label className="text-xs font-bold text-gray-400 uppercase tracking-widest">Top P</label>
                      <span className="text-xs text-green-500 font-mono">{modelConfig.topP}</span>
                    </div>
                    <input type="range" min="0" max="1" step="0.01" value={modelConfig.topP} onChange={(e) => setModelConfig({...modelConfig, topP: parseFloat(e.target.value)})} className="w-full h-1 bg-gray-800 rounded-lg appearance-none cursor-pointer accent-green-500"/>
                  </div>
                </div>

                <div className="mt-12 p-5 bg-black/40 rounded-3xl border border-gray-800 text-[10px] text-gray-500 uppercase leading-relaxed tracking-wider">
                   Adjusting parameters modifies neural weights and response randomness. Recommended for experienced operators only.
                </div>
             </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {showProfile && (
          <motion.div initial={{opacity:0}} animate={{opacity:1}} exit={{opacity:0}} className="fixed inset-0 z-[220] flex items-center justify-center p-4 bg-black/80 backdrop-blur-md">
            <motion.div initial={{scale:0.9, y:30}} animate={{scale:1, y:0}} className="w-full max-w-md bg-[#161718] border border-gray-800 p-10 rounded-[48px] shadow-2xl relative">
              <div className="absolute top-0 left-0 w-full h-1 bg-gradient-to-r from-transparent via-green-500 to-transparent"></div>
              <div className="flex justify-between items-center mb-10">
                <h3 className="text-xl font-bold google-sans flex items-center gap-3"><UserCheck className="text-green-500"/> Neural ID</h3>
                <button onClick={() => setShowProfile(false)} className="p-2 hover:bg-gray-800 rounded-full transition-colors"><X/></button>
              </div>
              <div className="flex flex-col items-center mb-10">
                <div className="w-28 h-28 bg-black border-2 border-green-500/40 rounded-[40px] flex items-center justify-center mb-6 shadow-[0_0_30px_rgba(34,197,94,0.1)]"><Terminal size={56} className="text-green-500"/></div>
                <h4 className="text-3xl font-bold">{user.name}</h4>
                <p className="text-green-500 font-mono text-[10px] tracking-widest mt-1 uppercase opacity-70">Operator_{user.username}</p>
              </div>
              <div className="space-y-4 mb-10">
                <div className="p-5 bg-black/40 rounded-[24px] border border-gray-800 flex items-center gap-5">
                  <div className="p-3 bg-gray-900 rounded-xl text-gray-500"><Mail size={20}/></div>
                  <div><p className="text-[9px] text-gray-600 uppercase font-bold tracking-widest">Linked Terminal</p><p className="text-sm font-medium">{user.email}</p></div>
                </div>
                <div className="p-5 bg-black/40 rounded-[24px] border border-gray-800 flex items-center gap-5">
                  <div className="p-3 bg-green-500/10 rounded-xl text-green-500"><ShieldCheck size={20}/></div>
                  <div><p className="text-[9px] text-gray-600 uppercase font-bold tracking-widest">Clearance Level</p><p className="text-sm font-medium">Verified System Administrator</p></div>
                </div>
              </div>
              <button onClick={handleLogout} className="w-full py-4 bg-red-950/20 hover:bg-red-900/40 text-red-500 rounded-[20px] font-bold transition-all flex items-center justify-center gap-2 border border-red-500/20 uppercase tracking-widest text-xs">Terminate Session</button>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {showHelp && (
        <div className="fixed inset-0 z-[220] flex items-center justify-center p-4 bg-black/80 backdrop-blur-md">
          <div className="bg-[#161718] border border-gray-800 p-10 rounded-[48px] max-w-sm w-full relative">
            <h3 className="text-2xl font-bold mb-6 flex items-center gap-3"><ShieldAlert className="text-orange-500"/> Technical Intel</h3>
            <p className="text-gray-400 text-sm leading-relaxed mb-10">Establishing an out-of-band communication link with the Knox Global Support Hub...</p>
            <a href="https://wa.me/94753181187?text=hi%20iam%20knox%20ai%20user" target="_blank" className="flex items-center gap-4 p-5 bg-green-600 hover:bg-green-700 rounded-[24px] font-bold text-white transition-all shadow-xl shadow-green-900/30">
              <Phone size={24}/>
              <div className="text-left">
                <p className="text-[10px] opacity-70 uppercase tracking-tighter">Emergency Override</p>
                <p className="text-lg">Connect Via WhatsApp</p>
              </div>
            </a>
            <button onClick={() => setShowHelp(false)} className="mt-6 w-full py-4 text-gray-500 font-bold hover:text-white transition-colors">Close Portal</button>
          </div>
        </div>
      )}

      <LiveOverlay isOpen={isLiveOpen} onClose={() => setIsLiveOpen(false)} />
    </div>
  );
};

export default App;
