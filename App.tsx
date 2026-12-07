import { useEffect, useMemo, useState } from "react";
import type { Session } from "@supabase/supabase-js";
import QRCode from "qrcode";
import {
  Activity, ArrowDownToLine, ArrowLeftRight, CheckCircle2, ChevronRight, CircleHelp,
  Clock3, Copy, FileLock2, FileText, Fingerprint, History, KeyRound, LayoutDashboard,
  LockKeyhole, LogOut, Mail, Menu, QrCode, Shield, ShieldCheck, SlidersHorizontal,
  Upload, UserRound, X
} from "lucide-react";
import { isSupabaseConfigured, supabase } from "./lib/supabase";
import { decryptBytes, encryptBytes, generateRsaKeyPair, packageToFile, readPackage, downloadBytes, textToBuffer, bytesToText, protectPrivateKey, unlockPrivateKey } from "./lib/crypto";
import type { EncryptedPackage } from "./lib/crypto";
import { logActivity } from "./lib/activity";

type Page = "dashboard" | "encrypt" | "decrypt" | "keys" | "history" | "privacy" | "help" | "settings";
type ActivityRow = { id: string; activity_type: string; created_at: string; details: Record<string, unknown> };

function App() {
  const [session, setSession] = useState<Session | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [authMode, setAuthMode] = useState<"login" | "signup" | "forgot">("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [notice, setNotice] = useState("");
  const [page, setPage] = useState<Page>("dashboard");
  const [mobileMenu, setMobileMenu] = useState(false);
  const [busy, setBusy] = useState(false);
  const [text, setText] = useState("");
  const [passphrase, setPassphrase] = useState("");
  const [result, setResult] = useState("");
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [decryptFile, setDecryptFile] = useState<File | null>(null);
  const [decryptPassword, setDecryptPassword] = useState("");
  const [privateKeyFile, setPrivateKeyFile] = useState<File | null>(null);
  const [keyPassphrase, setKeyPassphrase] = useState("");
  const [publicKey, setPublicKey] = useState("");
  const [privateKeyPackage, setPrivateKeyPackage] = useState<EncryptedPackage | null>(null);
  const [history, setHistory] = useState<ActivityRow[]>([]);
  const [qrData, setQrData] = useState("");

  useEffect(() => {
    if (!supabase) { setAuthLoading(false); return; }
    supabase.auth.getSession().then(({ data }) => { setSession(data.session); setAuthLoading(false); });
    const { data } = supabase.auth.onAuthStateChange((_event, next) => { setSession(next); });
    return () => data.subscription.unsubscribe();
  }, []);

  useEffect(() => { if (session?.user) void loadHistory(); }, [session?.user.id, page]);

  async function loadHistory() {
    if (!supabase || !session?.user) return;
    const { data } = await supabase.from("crypto_activities").select("id,activity_type,created_at,details")
      .eq("user_id", session.user.id).order("created_at", { ascending: false }).limit(50);
    setHistory((data || []) as ActivityRow[]);
  }

  async function authenticate() {
    if (!supabase) { setNotice("Connect Supabase first by adding your environment variables."); return; }
    setBusy(true); setNotice("");
    try {
      if (authMode === "signup") {
        const { error } = await supabase.auth.signUp({ email: email.trim(), password, options: { emailRedirectTo: window.location.origin } });
        if (error) throw error;
        setNotice("Registration submitted. Check your Gmail inbox and confirm your email before signing in. Supabase Auth enforces one account per email.");
      } else if (authMode === "forgot") {
        const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), { redirectTo: window.location.origin });
        if (error) throw error;
        setNotice("If the address is registered, a password-reset email will be sent.");
      } else {
        const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
        if (error) throw error;
      }
    } catch (e) { setNotice(e instanceof Error ? e.message : "Authentication failed."); }
    finally { setBusy(false); }
  }

  async function signOut() { await supabase?.auth.signOut(); setPage("dashboard"); }

  async function doEncryptText() {
    if (!session?.user || !text.trim()) return setNotice("Enter a message to encrypt.");
    setBusy(true); setNotice("");
    try {
      const pkg = await encryptBytes(textToBuffer(text), passphrase, { originalName: "message.txt", mimeType: "text/plain" });
      const serialized = JSON.stringify(pkg);
      setResult(serialized); setQrData(serialized);
      await logActivity(session.user.id, "message_encrypt", { characters: text.length, algorithm: "AES-256-GCM" });
      await loadHistory();
    } catch (e) { setNotice(e instanceof Error ? e.message : "Encryption failed."); }
    finally { setBusy(false); }
  }

  async function doEncryptFile() {
    if (!session?.user || !selectedFile) return setNotice("Choose a file first.");
    setBusy(true); setNotice("");
    try {
      const pkg = await encryptBytes(await selectedFile.arrayBuffer(), passphrase, { originalName: selectedFile.name, mimeType: selectedFile.type });
      packageToFile(pkg, `${selectedFile.name}.crypta.json`);
      await logActivity(session.user.id, "file_encrypt", { fileName: selectedFile.name, bytes: selectedFile.size, algorithm: "AES-256-GCM" });
      await loadHistory(); setNotice("File encrypted. The encrypted package was downloaded.");
    } catch (e) { setNotice(e instanceof Error ? e.message : "File encryption failed."); }
    finally { setBusy(false); }
  }

  async function doDecrypt() {
    if (!session?.user || !decryptFile) return setNotice("Choose an encrypted .json package.");
    setBusy(true); setNotice("");
    try {
      const pkg = await readPackage(decryptFile);
      const data = await decryptBytes(pkg, decryptPassword);
      if (pkg.originalName === "message.txt") setResult(bytesToText(data));
      else downloadBytes(data, pkg.originalName || "decrypted-file", pkg.mimeType || "application/octet-stream");
      await logActivity(session.user.id, "decrypt", { fileName: pkg.originalName || decryptFile.name, algorithm: pkg.algorithm });
      await loadHistory(); setNotice("Decryption successful.");
    } catch (e) { setNotice(e instanceof Error ? e.message : "Decryption failed."); }
    finally { setBusy(false); }
  }

  async function makeKeys() {
    if (!session?.user) return;
    setBusy(true); setNotice("");
    try {
      const pair = await generateRsaKeyPair();
      const protectedKey = await protectPrivateKey(pair.privateKey, keyPassphrase);
      setPublicKey(pair.publicKey); setPrivateKeyPackage(protectedKey);
      packageToFile(protectedKey, "crypta-protected-private-key.json");
      await logActivity(session.user.id, "key_generate", { algorithm: "RSA-OAEP-3072" });
      setNotice("RSA key pair generated. Public key is shown below; protected private key downloaded. Store both safely.");
    } catch (e) { setNotice(e instanceof Error ? e.message : "Key generation failed."); }
    finally { setBusy(false); }
  }

  async function makeQr() {
    try {
      const data = await QRCode.toDataURL(qrData || result, { width: 260, margin: 2, errorCorrectionLevel: "M" });
      setQrData(data);
    } catch { setNotice("Could not generate QR code."); }
  }

  const title = useMemo(() => ({
    dashboard: "Overview", encrypt: "Encrypt data", decrypt: "Decrypt data", keys: "Key vault",
    history: "Activity history", privacy: "Privacy & security", help: "Help center", settings: "Settings"
  }[page]), [page]);

  if (authLoading) return <div className="center-screen"><div className="spinner" />Loading secure workspace…</div>;
  if (!session) return <AuthScreen mode={authMode} setMode={setAuthMode} email={email} setEmail={setEmail}
    password={password} setPassword={setPassword} busy={busy} notice={notice} onSubmit={authenticate} configured={isSupabaseConfigured} />;

  const nav = [
    ["dashboard", LayoutDashboard, "Overview"], ["encrypt", LockKeyhole, "Encrypt"], ["decrypt", ArrowDownToLine, "Decrypt"],
    ["keys", KeyRound, "Key vault"], ["history", History, "Activity history"]
  ] as const;
  const secondary = [["privacy", ShieldCheck, "Privacy & security"], ["help", CircleHelp, "Help center"], ["settings", SlidersHorizontal, "Settings"]] as const;

  return <div className="app-shell">
    <aside className={`sidebar ${mobileMenu ? "open" : ""}`}>
      <div className="brand"><div className="brand-mark"><Shield size={22}/></div><div><b>CRYPTA</b><small>SECURE WORKSPACE</small></div><button className="mobile-close" onClick={() => setMobileMenu(false)}><X/></button></div>
      <div className="workspace-label">WORKSPACE</div>
      <nav>{nav.map(([id, Icon, label]) => <button key={id} className={page === id ? "nav-item active" : "nav-item"} onClick={() => { setPage(id); setMobileMenu(false); }}><Icon size={18}/>{label}{page === id && <ChevronRight size={15} className="nav-arrow"/>}</button>)}</nav>
      <div className="workspace-label lower">PREFERENCES</div>
      <nav>{secondary.map(([id, Icon, label]) => <button key={id} className={page === id ? "nav-item active" : "nav-item"} onClick={() => { setPage(id); setMobileMenu(false); }}><Icon size={18}/>{label}</button>)}</nav>
      <div className="sidebar-bottom"><div className="secure-pill"><span/> Browser encryption active</div><div className="user-mini"><div className="avatar"><UserRound size={17}/></div><div className="user-info"><b>{session.user.email}</b><small>Verified account</small></div><button title="Sign out" onClick={signOut}><LogOut size={17}/></button></div></div>
    </aside>
    {mobileMenu && <div className="scrim" onClick={() => setMobileMenu(false)}/>}
    <main className="main-area">
      <header className="topbar"><button className="menu-toggle" onClick={() => setMobileMenu(true)}><Menu/></button><div><span className="crumb">CRYPTA / </span><b>{title}</b></div><div className="top-right"><span className="online-dot"/> <span>All systems ready</span><div className="avatar"><UserRound size={17}/></div></div></header>
      <div className="content">
        <div className="page-heading"><div><div className="eyebrow">YOUR PRIVATE CRYPTOGRAPHY SPACE</div><h1>{title}</h1><p>Protect your information with modern browser-based cryptography.</p></div><div className="date-chip"><ShieldCheck size={16}/> End-to-end on this device</div></div>
        {notice && <div className="notice"><CheckCircle2 size={17}/><span>{notice}</span><button onClick={() => setNotice("")}><X size={15}/></button></div>}
        {page === "dashboard" && <Dashboard history={history} setPage={setPage} />}
        {page === "encrypt" && <section className="panel"><div className="panel-head"><div><h2><LockKeyhole size={19}/> Encryption studio</h2><p>Encrypt messages or files locally using AES-256-GCM.</p></div><span className="tag green">CLIENT-SIDE</span></div>
          <div className="form-grid"><div className="field full"><label>MESSAGE ENCRYPTION</label><textarea rows={5} value={text} onChange={e => setText(e.target.value)} placeholder="Write the message you want to protect…"/></div>
            <div className="field"><label>ENCRYPTION PASSPHRASE</label><input type="password" value={passphrase} onChange={e => setPassphrase(e.target.value)} placeholder="At least 10 characters"/><small>Keep this passphrase safe. It cannot be recovered.</small></div>
            <div className="field"><label>FILE ENCRYPTION</label><label className="file-drop"><Upload/><span>{selectedFile ? selectedFile.name : "Choose a document, image or any file"}</span><input type="file" onChange={e => setSelectedFile(e.target.files?.[0] || null)}/></label></div>
          </div><div className="action-row"><button className="primary-btn" disabled={busy} onClick={doEncryptText}><LockKeyhole size={16}/> Encrypt message</button><button className="secondary-btn" disabled={busy} onClick={doEncryptFile}><FileLock2 size={16}/> Encrypt selected file</button></div>
          {result && <div className="result-box"><div className="result-head">ENCRYPTED MESSAGE PACKAGE <button onClick={() => navigator.clipboard.writeText(result)}><Copy size={14}/> Copy</button><button onClick={() => packageToFile(JSON.parse(result), "encrypted-message.crypta.json")}><ArrowDownToLine size={14}/> Download</button></div><pre>{result}</pre></div>}
        </section>}
        {page === "decrypt" && <section className="panel"><div className="panel-head"><div><h2><ArrowDownToLine size={19}/> Decryption studio</h2><p>Restore your original message or file using the correct passphrase.</p></div><span className="tag blue">AES-256-GCM</span></div>
          <div className="form-grid"><div className="field full"><label>ENCRYPTED PACKAGE (.JSON)</label><label className="file-drop"><Upload/><span>{decryptFile ? decryptFile.name : "Select a .crypta.json encrypted package"}</span><input type="file" accept=".json,application/json" onChange={e => setDecryptFile(e.target.files?.[0] || null)}/></label></div><div className="field full"><label>DECRYPTION PASSPHRASE</label><input type="password" value={decryptPassword} onChange={e => setDecryptPassword(e.target.value)} placeholder="Enter the original encryption passphrase"/></div></div>
          <button className="primary-btn" disabled={busy} onClick={doDecrypt}><ArrowDownToLine size={16}/> Decrypt package</button>
          {result && <div className="result-box"><div className="result-head">OUTPUT <button onClick={() => navigator.clipboard.writeText(result)}><Copy size={14}/> Copy</button></div><pre>{result}</pre></div>}
        </section>}
        {page === "keys" && <section className="panel"><div className="panel-head"><div><h2><KeyRound size={19}/> RSA key management</h2><p>Generate a 3072-bit RSA-OAEP key pair. Your private key is encrypted before download.</p></div><span className="tag green">RSA-OAEP</span></div>
          <div className="field"><label>PRIVATE KEY PROTECTION PASSPHRASE</label><input type="password" value={keyPassphrase} onChange={e => setKeyPassphrase(e.target.value)} placeholder="Use a strong, unique passphrase"/></div>
          <button className="primary-btn" disabled={busy || keyPassphrase.length < 10} onClick={makeKeys}><Fingerprint size={16}/> Generate key pair</button>
          {publicKey && <div className="result-box"><div className="result-head">PUBLIC KEY — SAFE TO SHARE <button onClick={() => navigator.clipboard.writeText(publicKey)}><Copy size={14}/> Copy</button></div><pre>{publicKey}</pre><p className="muted">The protected private-key package was downloaded. Never share your private key or its passphrase.</p></div>}
          <div className="security-note"><ShieldCheck/><div><b>Key safety</b><p>This starter generates and protects RSA keys locally. Keep secure offline backups. RSA is suitable for wrapping small keys, not encrypting large files directly.</p></div></div>
        </section>}
        {page === "history" && <section className="panel"><div className="panel-head"><div><h2><History size={19}/> Recent activity</h2><p>Your account's recent cryptography events.</p></div><button className="secondary-btn small" onClick={loadHistory}>Refresh</button></div><HistoryList history={history}/></section>}
        {page === "privacy" && <InfoPage title="Privacy by design" icon={<ShieldCheck/>} items={[["Local encryption","Messages and files are encrypted in your browser using the Web Crypto API. Plaintext files are not uploaded by this application."],["Account data","Supabase stores account identity and activity metadata. Activity details should never contain plaintext, passwords, private keys or encryption passphrases."],["Private keys","Private keys must remain encrypted with a strong passphrase. Anyone with both the private-key file and its passphrase may be able to decrypt data."],["Limitations","This starter is not a certified audited product. Review the implementation and obtain an independent security audit before handling sensitive production data."]]} />}
        {page === "help" && <InfoPage title="Help center" icon={<CircleHelp/>} items={[["How do I encrypt a message?","Open Encrypt, enter your message and a strong passphrase, then select Encrypt message. Save the downloaded package."],["How do I decrypt a file?","Open Decrypt, select the encrypted JSON package and enter the exact passphrase used during encryption."],["What if I forget my passphrase?","Password-based encryption cannot be reversed without the correct passphrase. There is no recovery backdoor."],["Why do I need HTTPS?","The browser Web Crypto API requires a secure context. Use localhost for development and HTTPS for deployment."]]} />}
        {page === "settings" && <section className="panel"><h2><SlidersHorizontal size={19}/> Account settings</h2><div className="settings-row"><div><b>Email address</b><p>{session.user.email}</p></div><span className="tag green">Authenticated</span></div><div className="settings-row"><div><b>Password</b><p>Reset your password using a secure email link.</p></div><button className="secondary-btn small" onClick={async () => { if (!supabase || !session.user.email) return; const { error } = await supabase.auth.resetPasswordForEmail(session.user.email, { redirectTo: window.location.origin }); setNotice(error ? error.message : "Password reset email requested."); }}>Send reset email</button></div><div className="settings-row"><div><b>Sign out</b><p>End this session on this device.</p></div><button className="danger-btn" onClick={signOut}><LogOut size={15}/> Sign out</button></div></section>}
        {qrData && page === "encrypt" && <section className="panel qr-panel"><div><h2><QrCode size={18}/> QR sharing</h2><p>Generate a QR code from the encrypted message package. Anyone scanning it still needs the passphrase.</p><button className="secondary-btn" onClick={makeQr}>Generate QR code</button></div>{qrData.startsWith("data:image") && <img src={qrData} alt="Encrypted message QR code"/>}</section>}
        <footer>CRYPTA © {new Date().getFullYear()} <span>Built for privacy. Use responsibly.</span></footer>
      </div>
    </main>
  </div>;
}

function AuthScreen({ mode, setMode, email, setEmail, password, setPassword, busy, notice, onSubmit, configured }: {
  mode: "login" | "signup" | "forgot"; setMode: (v: "login" | "signup" | "forgot") => void;
  email: string; setEmail: (v: string) => void; password: string; setPassword: (v: string) => void;
  busy: boolean; notice: string; onSubmit: () => void; configured: boolean;
}) {
  return <div className="auth-screen"><div className="auth-decoration decor-one"/><div className="auth-decoration decor-two"/>
    <div className="auth-left"><div className="brand auth-brand"><div className="brand-mark"><Shield/></div><div><b>CRYPTA</b><small>SECURE WORKSPACE</small></div></div><div className="auth-copy"><span className="eyebrow">PRIVACY IS NOT OPTIONAL</span><h1>Your data.<br/><em>Your control.</em></h1><p>A modern cryptography workspace for protecting messages, files and digital identity.</p><div className="auth-feature"><ShieldCheck/><span>Browser-based encryption with AES-256-GCM</span></div><div className="auth-feature"><Fingerprint/><span>Secure identity and key management</span></div><div className="auth-feature"><Activity/><span>Transparent account activity history</span></div></div><div className="auth-foot">CRYPTA SECURITY SYSTEMS · PRIVATE BY DESIGN</div></div>
    <div className="auth-right"><div className="auth-card"><div className="auth-card-icon"><LockKeyhole/></div><div className="eyebrow">SECURE ACCESS</div><h2>{mode === "login" ? "Welcome back" : mode === "signup" ? "Create your account" : "Reset password"}</h2><p>{mode === "login" ? "Sign in to access your private workspace." : mode === "signup" ? "Register with your email to get started." : "We'll send a password reset link to your email."}</p>
      {!configured && <div className="notice warning">Supabase is not configured. Add your project URL and anon key to .env.</div>}
      <div className="field"><label>EMAIL ADDRESS</label><div className="input-icon"><Mail/><input type="email" value={email} onChange={e => setEmail(e.target.value)} placeholder="you@example.com"/></div></div>
      {mode !== "forgot" && <div className="field"><label>PASSWORD</label><div className="input-icon"><KeyRound/><input type="password" value={password} onChange={e => setPassword(e.target.value)} placeholder="At least 10 characters" onKeyDown={e => e.key === "Enter" && onSubmit()}/></div></div>}
      {mode === "login" && <div className="forgot-row"><button onClick={() => setMode("forgot")}>Forgot password?</button></div>}
      {notice && <div className="notice">{notice}</div>}
      <button className="primary-btn auth-submit" disabled={busy || !configured || !email || (mode !== "forgot" && !password)} onClick={onSubmit}>{busy ? "Please wait…" : mode === "login" ? "Sign in securely" : mode === "signup" ? "Create account" : "Send reset link"}<ChevronRight size={17}/></button>
      <div className="auth-switch">{mode === "login" ? "New to Crypta?" : "Already registered?"} <button onClick={() => setMode(mode === "login" ? "signup" : "login")}>{mode === "login" ? "Create account" : "Sign in"}</button></div>
      {mode === "forgot" && <div className="auth-switch"><button onClick={() => setMode("login")}>Back to sign in</button></div>}
      <div className="auth-legal"><ShieldCheck size={14}/> Your credentials are handled by Supabase Auth.</div>
    </div></div>
  </div>;
}

function Dashboard({ history, setPage }: { history: ActivityRow[]; setPage: (p: Page) => void }) {
  const encCount = history.filter(x => x.activity_type.includes("encrypt")).length;
  const decCount = history.filter(x => x.activity_type.includes("decrypt")).length;
  return <><div className="welcome-banner"><div><div className="eyebrow">SECURITY OVERVIEW</div><h2>Keep your digital world protected.</h2><p>Encrypt sensitive information before sharing or storing it.</p><button className="light-btn" onClick={() => setPage("encrypt")}>Start encrypting <ChevronRight size={16}/></button></div><div className="banner-art"><div className="orbit orbit-a"/><div className="orbit orbit-b"/><div className="shield-large"><ShieldCheck size={60}/></div><div className="float-lock"><LockKeyhole/></div></div></div>
    <div className="stats-grid"><Stat icon={<LockKeyhole/>} label="Encryption events" value={String(encCount)} tone="violet"/><Stat icon={<ArrowDownToLine/>} label="Decryption events" value={String(decCount)} tone="cyan"/><Stat icon={<Activity/>} label="Recent activities" value={String(history.length)} tone="green"/></div>
    <div className="dashboard-grid"><div className="panel"><div className="panel-head"><div><h2><Clock3 size={18}/> Recent activity</h2><p>Latest events recorded for your account.</p></div><button className="text-btn" onClick={() => setPage("history")}>View all <ChevronRight size={15}/></button></div><HistoryList history={history.slice(0,5)}/></div>
      <div className="panel quick-panel"><h2>Quick actions</h2><p>Choose a task to get started.</p><button onClick={() => setPage("encrypt")}><div className="quick-icon purple"><LockKeyhole/></div><span><b>Encrypt data</b><small>Protect a message or file</small></span><ChevronRight/></button><button onClick={() => setPage("decrypt")}><div className="quick-icon blue"><ArrowDownToLine/></div><span><b>Decrypt data</b><small>Restore protected content</small></span><ChevronRight/></button><button onClick={() => setPage("keys")}><div className="quick-icon green"><KeyRound/></div><span><b>Manage keys</b><small>Generate an RSA key pair</small></span><ChevronRight/></button></div></div>
  </>;
}
function Stat({ icon, label, value, tone }: { icon: React.ReactNode; label: string; value: string; tone: string }) {
  return <div className="stat-card"><div className={`stat-icon ${tone}`}>{icon}</div><div><small>{label}</small><strong>{value}</strong><span>In recent activity</span></div></div>;
}
function HistoryList({ history }: { history: ActivityRow[] }) {
  if (!history.length) return <div className="empty-state"><History size={28}/><b>No activity yet</b><p>Your encryption and decryption events will appear here.</p></div>;
  return <div className="history-list">{history.map(item => <div className="history-row" key={item.id}><div className="history-icon"><FileText size={17}/></div><div className="history-main"><b>{item.activity_type.replaceAll("_", " ").replace(/\b\w/g, c => c.toUpperCase())}</b><small>{String(item.details?.fileName || item.details?.algorithm || "Cryptography operation")}</small></div><time>{new Date(item.created_at).toLocaleString()}</time><span className="status-dot"/></div>)}</div>;
}
function InfoPage({ title, icon, items }: { title: string; icon: React.ReactNode; items: [string, string][] }) {
  return <section className="panel"><h2>{icon} {title}</h2><div className="info-list">{items.map(([heading, body]) => <div key={heading}><b>{heading}</b><p>{body}</p></div>)}</div></section>;
}
export default App;
