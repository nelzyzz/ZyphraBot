const TelegramBot = require('node-telegram-bot-api');
const fs = require('fs');
const crypto = require('crypto');
const express = require('express');

// ==================== CONFIG ====================
const TOKEN = process.env.BOT_TOKEN || 'YOUR_TOKEN_HERE';
const ADMIN_IDS = (process.env.ADMIN_IDS || '7842341917').split(',');
const PORT = process.env.PORT || 10000;
const CREDIT = 'nelzyrzz';

if (!TOKEN || TOKEN === 'YOUR_TOKEN_HERE') {
    console.error('❌ BOT_TOKEN missing! Set in Render Environment Variables.');
    process.exit(1);
}

const bot = new TelegramBot(TOKEN, { polling: { interval: 1500, params: { timeout: 20 } } });
const app = express();
app.use(express.json());

// ==================== DATA ====================
const DATA_DIR = './data';
if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR);

function loadJSON(f) { try { return JSON.parse(fs.readFileSync(`${DATA_DIR}/${f}.json`, 'utf-8')); } catch(e) { return null; } }
function saveJSON(f, d) { fs.writeFileSync(`${DATA_DIR}/${f}.json`, JSON.stringify(d, null, 2), 'utf-8'); }

if (!loadJSON('users')) saveJSON('users', {});
if (!loadJSON('daily')) saveJSON('daily', { date: new Date().toISOString().split('T')[0] });
if (!loadJSON('vipCodes')) saveJSON('vipCodes', []);
if (!loadJSON('stats')) saveJSON('stats', { totalChecked: 0, totalUsers: 0 });

// ==================== HELPERS ====================
function getToday() { return new Date().toISOString().split('T')[0]; }
function resetDaily() { const t = getToday(); const d = loadJSON('daily'); if (!d || d.date !== t) { saveJSON('daily', { date: t }); return true; } return false; }
function getUserDaily(uid) { resetDaily(); const d = loadJSON('daily'); return (d && d[uid]) ? d[uid] : 0; }
function addUserDaily(uid, n) { resetDaily(); const d = loadJSON('daily') || {}; d[uid] = (d[uid] || 0) + n; d.date = getToday(); saveJSON('daily', d); }

function isVip(cid) { const u = loadJSON('users'); return !!(u && u[String(cid)] && u[String(cid)].vip); }
function isVerified(cid) { const u = loadJSON('users'); return !!(u && u[String(cid)] && u[String(cid)].verified); }
function isAdmin(cid) { return ADMIN_IDS.includes(String(cid)); }
function getBadge(cid) { return isAdmin(cid) ? '👑 ADMIN' : isVip(cid) ? '💎 VIP' : isVerified(cid) ? '✅ USER' : '⚠️ GUEST'; }

function extractField(block, regex, group) {
    group = group || 1;
    const m = block.match(regex);
    return m ? m[group].trim() : '';
}

function analyzeAccount(block) {
    const account = extractField(block, /^Account:\s*(.+)$/im) || block.split('\n')[0] || block;
    const email = extractField(block, /^Email:\s*(.+)$/im);
    const mobile = extractField(block, /^Mobile:\s*(.+)$/im);
    const country = extractField(block, /^Country:\s*(.+)$/im);
    const level = extractField(block, /^Account Level:\s*(.+)$/im);
    const fbStatus = extractField(block, /^Facebook Status:\s*(.+)$/im);
    const status = extractField(block, /^Account Status:\s*(.+)$/im);
    const uid = extractField(block, /^UID:\s*(\S+)$/im);
    const username = extractField(block, /^Username:\s*(.+)$/im);
    const garenaShell = extractField(block, /^Garena Shell:\s*(.+)$/im) || '0';
    const ign = extractField(block, /^IGN:\s*(.+)$/im);
    const emailVerified = email.includes('(Verified)');
    const hasMobile = !!(mobile && mobile !== 'N/A' && mobile.length > 5);
    const fbConnected = fbStatus === 'CONNECTED';
    const isClean = emailVerified && hasMobile && fbConnected;
    const hasCODM = !!(level && level !== 'N/A' && parseInt(level) > 0);
    return { account, uid, username, garenaShell: parseInt(garenaShell) || 0, email, mobile, country, level: parseInt(level) || 0, ign, fbStatus, status, isClean, hasCODM, emailVerified, hasMobile, fbConnected };
}

function progressBar(pct) {
    const f = Math.round(pct / 4);
    return '█'.repeat(Math.min(f, 25)) + '░'.repeat(Math.max(25 - f, 0));
}
function div() { return '━━━━━━━━━━━━━━━━━━━━'; }

// ==================== SET COMMANDS ====================
bot.setMyCommands([
    { command: 'start', description: '🚀 Start' },
    { command: 'verify', description: '✅ Verify' },
    { command: 'getvip', description: '💎 Get VIP' },
    { command: 'activate', description: '🔓 Activate VIP' },
    { command: 'check', description: '🔍 Check account' },
    { command: 'stats', description: '📊 Stats' },
    { command: 'leaderboard', description: '🏆 Top Users' },
    { command: 'help', description: '❓ Help' }
]).then(() => console.log('✅ Commands set')).catch(e => console.log('⚠️ Command error:', e.message));

// ==================== /start ====================
bot.onText(/\/start/, (msg) => {
    const chatId = msg.chat.id;
    const users = loadJSON('users') || {};
    if (!users[String(chatId)]) {
        users[String(chatId)] = { userId: chatId, verified: false, vip: false, totalChecked: 0, createdAt: new Date().toISOString() };
        saveJSON('users', users);
        const stats = loadJSON('stats') || {};
        stats.totalUsers = (stats.totalUsers || 0) + 1;
        saveJSON('stats', stats);
    }
    const badge = getBadge(chatId);
    const verified = isVerified(chatId);
    let m = `✨ *COMBO CLEANER ∞*\n\`${div()}\`\n\n👤 ${badge}\n🆔 \`${chatId}\`\n📦 ♾️ Unlimited\n\n`;
    m += verified ? `📤 Send .txt file\n🔍 /check user:pass\n💎 /getvip\n📊 /stats\n🏆 /leaderboard` : `⚠️ /verify first`;
    m += `\n\n\`${div()}\`\n⚡ ${CREDIT}`;
    bot.sendMessage(chatId, m, { parse_mode: 'Markdown' }).catch(e => console.log('Start error:', e.message));
});

// ==================== /verify ====================
bot.onText(/\/verify/, (msg) => {
    const chatId = msg.chat.id;
    const users = loadJSON('users') || {};
    if (!users[String(chatId)]) users[String(chatId)] = { userId: chatId, verified: false, vip: false, totalChecked: 0, createdAt: new Date().toISOString() };
    users[String(chatId)].verified = true;
    saveJSON('users', users);
    bot.sendMessage(chatId, `✅ *VERIFIED!*\n\`${div()}\`\n\n♾️ Unlimited access unlocked!\n\n📤 Send .txt file\n🔍 /check user:pass`, { parse_mode: 'Markdown' }).catch(e => console.log('Verify error:', e.message));
});

// ==================== /getvip ====================
bot.onText(/\/getvip/, (msg) => {
    const chatId = msg.chat.id;
    if (!isVerified(chatId)) return bot.sendMessage(chatId, '⚠️ /verify first');
    if (isVip(chatId)) return bot.sendMessage(chatId, '💎 Already VIP');
    const code = crypto.randomBytes(6).toString('hex').toUpperCase();
    const vipCodes = loadJSON('vipCodes') || [];
    vipCodes.push({ code, userId: chatId, status: 'pending', createdAt: new Date().toISOString() });
    saveJSON('vipCodes', vipCodes);
    bot.sendMessage(chatId, `💎 *VIP CODE*\n\`${div()}\`\n\n🔑 \`${code}\`\n⏳ Pending admin approval\n\n/activate ${code}`, { parse_mode: 'Markdown' }).catch(() => {});
    ADMIN_IDS.forEach(a => bot.sendMessage(a, `💎 VIP Request\n👤 \`${chatId}\`\n🔑 \`${code}\`\n\n/approve ${code}`, { parse_mode: 'Markdown' }).catch(() => {}));
});

// ==================== /activate ====================
bot.onText(/\/activate (.+)/, (msg, match) => {
    const chatId = msg.chat.id;
    const code = match[1].trim().toUpperCase();
    const vipCodes = loadJSON('vipCodes') || [];
    const entry = vipCodes.find(c => c.code === code && c.status === 'approved' && c.userId === chatId);
    if (!entry) return bot.sendMessage(chatId, '❌ Invalid or unapproved code.');
    const users = loadJSON('users') || {};
    if (!users[String(chatId)]) users[String(chatId)] = { userId: chatId, verified: true, vip: false, totalChecked: 0 };
    users[String(chatId)].vip = true;
    saveJSON('users', users);
    entry.status = 'activated';
    saveJSON('vipCodes', vipCodes);
    bot.sendMessage(chatId, `💎 *VIP ACTIVATED!*\n\`${div()}\`\n\n✨ Unlimited access\n🏆 VIP badge\n⚡ Priority support`, { parse_mode: 'Markdown' }).catch(() => {});
});

// ==================== /check ====================
bot.onText(/\/check (.+)/, (msg, match) => {
    const chatId = msg.chat.id;
    if (!isVerified(chatId)) return bot.sendMessage(chatId, '⚠️ /verify first');
    const text = match[1];
    const acc = analyzeAccount(text.includes('Account:') ? text : `Account: ${text}\n`);
    const badge = getBadge(chatId);
    const m = `\`${div()}\`\n🔍 *CHECK RESULT*\n\`${div()}\`\n\n🔑 \`${acc.account}\`\n👤 ${acc.username || 'N/A'}\n📧 ${acc.emailVerified ? '✅ Verified' : '❌ Not'}\n📱 ${acc.hasMobile ? '✅ ' + acc.mobile : '❌ N/A'}\n🌍 ${acc.country || 'N/A'} | 🎮 Lv.${acc.level}\n🔒 FB: ${acc.fbConnected ? '✅' : '❌'}\n🔰 ${acc.status || 'Not Clean'}\n\n${acc.isClean ? '✨ CLEAN' : '⊘ NOT CLEAN'} | ${acc.hasCODM ? '◈ CODM' : '○ NO CODM'}\n\`${div()}\`\n${badge} | ${CREDIT}`;
    addUserDaily(chatId, 1);
    bot.sendMessage(chatId, m, { parse_mode: 'Markdown' }).catch(() => {});
});

// ==================== /stats ====================
bot.onText(/\/stats/, (msg) => {
    const chatId = msg.chat.id;
    const used = getUserDaily(chatId);
    const users = loadJSON('users') || {};
    const u = users[String(chatId)] || {};
    const stats = loadJSON('stats') || {};
    bot.sendMessage(chatId, `\`${div()}\`\n📊 *STATS*\n\`${div()}\`\n\n📋 Today: ${used.toLocaleString()}\n📦 Total: ${(u.totalChecked || 0).toLocaleString()}\n💎 VIP: ${isVip(chatId) ? 'Yes' : 'No'}\n✅ Verified: ${isVerified(chatId) ? 'Yes' : 'No'}\n\n👑 Admins: ${ADMIN_IDS.length}\n👥 Users: ${stats.totalUsers || 0}\n📦 All Checks: ${(stats.totalChecked || 0).toLocaleString()}\n\n\`${div()}\`\n${CREDIT}`, { parse_mode: 'Markdown' }).catch(() => {});
});

// ==================== /leaderboard ====================
bot.onText(/\/leaderboard/, (msg) => {
    const users = loadJSON('users') || {};
    const sorted = Object.entries(users).filter(([_, d]) => d.verified).sort((a, b) => (b[1].totalChecked || 0) - (a[1].totalChecked || 0)).slice(0, 10);
    let lb = `\`${div()}\`\n🏆 *TOP 10*\n\`${div()}\`\n\n`;
    if (sorted.length === 0) lb += 'No users yet.';
    else sorted.forEach(([uid, data], i) => { lb += `${['🥇','🥈','🥉'][i]||'•'} ${data.vip?'💎':''} \`${uid}\` — ${(data.totalChecked||0).toLocaleString()}\n`; });
    lb += `\n\`${div()}\`\n${CREDIT}`;
    bot.sendMessage(msg.chat.id, lb, { parse_mode: 'Markdown' }).catch(() => {});
});

// ==================== /help ====================
bot.onText(/\/help/, (msg) => {
    bot.sendMessage(msg.chat.id, `\`${div()}\`\n❓ *HELP*\n\`${div()}\`\n\n📤 Send .txt file — Bulk check\n🔍 /check user:pass — Single check\n💎 /getvip — Get VIP code\n🔓 /activate <code> — Activate VIP\n📊 /stats — Your statistics\n🏆 /leaderboard — Top users\n\n♾️ Unlimited checks\n24/7 Online\n\n\`${div()}\`\n${CREDIT}`, { parse_mode: 'Markdown' }).catch(() => {});
});

// ==================== ADMIN ====================
bot.onText(/\/approve (.+)/, (msg, match) => {
    if (!isAdmin(msg.chat.id)) return;
    const code = match[1].trim().toUpperCase();
    const vipCodes = loadJSON('vipCodes') || [];
    const entry = vipCodes.find(c => c.code === code && c.status === 'pending');
    if (!entry) return bot.sendMessage(msg.chat.id, '❌ Not found.');
    entry.status = 'approved';
    saveJSON('vipCodes', vipCodes);
    bot.sendMessage(entry.userId, `✅ *Approved!*\n/activate ${code}`, { parse_mode: 'Markdown' }).catch(() => {});
    bot.sendMessage(msg.chat.id, `✅ Approved ${code}`);
});

bot.onText(/\/broadcast (.+)/, (msg, match) => {
    if (!isAdmin(msg.chat.id)) return;
    const users = loadJSON('users') || {};
    let sent = 0;
    for (const [uid, data] of Object.entries(users)) {
        if (data.verified) { bot.sendMessage(uid, `📢 ${match[1]}\n\n— ${CREDIT}`).catch(() => {}); sent++; }
    }
    bot.sendMessage(msg.chat.id, `📢 Sent to ${sent} users.`);
});

// ==================== FILE HANDLER ====================
bot.on('document', async (msg) => {
    const chatId = msg.chat.id;
    if (!isVerified(chatId)) return bot.sendMessage(chatId, '⚠️ /verify first');
    const doc = msg.document;
    if (!doc.file_name || !doc.file_name.endsWith('.txt')) return bot.sendMessage(chatId, '❌ Only .txt files supported.');

    let statusMsg;
    try { statusMsg = await bot.sendMessage(chatId, '⏳ Downloading file...'); }
    catch(e) { return; }

    try {
        const fileLink = await bot.getFileLink(doc.file_id);
        const response = await fetch(fileLink);
        const rawText = await response.text();

        const lines = rawText.split(/\r?\n/).map(l => l.trim()).filter(l => l.length > 5);
        if (lines.length === 0) return bot.editMessageText('❌ File is empty.', { chat_id: chatId, message_id: statusMsg.message_id });

        const uniqueLines = [...new Set(lines)];
        const dups = lines.length - uniqueLines.length;
        const remaining = uniqueLines.length;

        await bot.editMessageText(`🧹 *CLEANING*\n\`${div()}\`\n\n📋 Lines: ${lines.length}\n✅ Unique: ${uniqueLines.length}\n🔄 Dups: ${dups}\n📦 To check: ${remaining}\n\n⏳ Starting...`, { chat_id: chatId, message_id: statusMsg.message_id, parse_mode: 'Markdown' });

        let valid = 0, invalid = 0, cleanCount = 0, notCleanCount = 0, hasCODM = 0, noCODM = 0, topLevel = 0, topShell = 0;
        const countries = {};
        const startTime = Date.now();

        for (let i = 0; i < remaining; i++) {
            try {
                const acc = analyzeAccount(uniqueLines[i].includes('Account:') ? uniqueLines[i] : `Account: ${uniqueLines[i]}\n`);
                if (acc.isClean) cleanCount++; else notCleanCount++;
                if (acc.hasCODM) hasCODM++; else noCODM++;
                if (acc.level > topLevel) topLevel = acc.level;
                if (acc.garenaShell > topShell) topShell = acc.garenaShell;
                if (acc.country) countries[acc.country] = (countries[acc.country] || 0) + 1;
                valid++;
            } catch (e) { invalid++; }

            if ((i + 1) % 200 === 0 || i === remaining - 1) {
                const pct = Math.round(((i + 1) / remaining) * 100);
                const elapsed = Math.floor((Date.now() - startTime) / 1000);
                const mins = Math.floor(elapsed / 60), secs = elapsed % 60;
                const rate = ((i + 1) / Math.max(elapsed, 1)).toFixed(1);
                try {
                    await bot.editMessageText(`\`${div()}\`\n🧹 *CHECKING ${pct}%*\n\`${div()}\`\n${progressBar(pct)}\n${i + 1}/${remaining} | ${rate}/s | ${mins}m ${secs}s\n\`${div()}\`\n✔ ${valid} | ✖ ${invalid}\n✨ ${cleanCount} | ⊘ ${notCleanCount}\n◈ ${hasCODM} | ○ ${noCODM}\n\`${div()}\`\n▲ Lv.${topLevel} | ◆ ${topShell}\n\n${CREDIT}`, { chat_id: chatId, message_id: statusMsg.message_id, parse_mode: 'Markdown' });
                } catch (e) {}
            }
        }

        addUserDaily(chatId, remaining);
        const users = loadJSON('users') || {};
        if (users[String(chatId)]) users[String(chatId)].totalChecked = (users[String(chatId)].totalChecked || 0) + remaining;
        const stats = loadJSON('stats') || {};
        stats.totalChecked = (stats.totalChecked || 0) + remaining;
        saveJSON('stats', stats);
        saveJSON('users', users);

        let cs = '';
        const flags = { 'PH': '🇵🇭 Philippines', 'TH': '🇹🇭 Thailand', 'SG': '🇸🇬 Singapore', 'VN': '🇻🇳 Vietnam', 'ID': '🇮🇩 Indonesia', 'MY': '🇲🇾 Malaysia', 'US': '🇺🇸 USA', 'GB': '🇬🇧 UK', 'CA': '🇨🇦 Canada', 'AU': '🇦🇺 Australia', 'FR': '🇫🇷 France', 'DE': '🇩🇪 Germany', 'NL': '🇳🇱 Netherlands', 'CO': '🇨🇴 Colombia', 'SC': '🇸🇨 Seychelles', 'TM': '🇹🇲 Turkmenistan', 'GH': '🇬🇭 Ghana', 'TW': '🇹🇼 Taiwan' };
        Object.entries(countries).sort((a, b) => b[1] - a[1]).slice(0, 10).forEach(([c, n]) => { cs += `${flags[c] || '🌍 ' + c}: ${n}\n`; });

        const elapsed = Math.floor((Date.now() - startTime) / 1000);
        const mins = Math.floor(elapsed / 60), secs = elapsed % 60;
        const badge = getBadge(chatId);

        await bot.editMessageText(`\`${div()}\`\n✅ *COMPLETE — ${badge}*\n\`${div()}\`\n${progressBar(100)}\n${remaining}/${remaining} | ${((remaining) / Math.max(elapsed, 1)).toFixed(1)}/s | ${mins}m ${secs}s\n\`${div()}\`\n✔ ${valid} | ✖ ${invalid}\n✨ ${cleanCount} | ⊘ ${notCleanCount}\n◈ ${hasCODM} | ○ ${noCODM}\n\`${div()}\`\n▲ Lv.${topLevel} | ◆ ${topShell}\n\`${div()}\`\n${cs}\`${div()}\`\n⚡ ${CREDIT}`, { chat_id: chatId, message_id: statusMsg.message_id, parse_mode: 'Markdown' });
    } catch (e) {
        try { bot.editMessageText(`❌ Error: ${e.message}`, { chat_id: chatId, message_id: statusMsg.message_id }); } catch (e2) {}
    }
});

// ==================== SERVER ====================
app.get('/', (req, res) => res.send(`Combo Cleaner ∞ by ${CREDIT} — Online`));
app.get('/ping', (req, res) => res.json({ status: 'alive', uptime: Math.floor(process.uptime()) }));
app.listen(PORT, () => console.log(`🚀 Server on port ${PORT}`));
console.log(`🚀 Combo Cleaner ∞ by ${CREDIT} — Ready!`);
