const TelegramBot = require('node-telegram-bot-api');
const fs = require('fs');
const crypto = require('crypto');
const express = require('express');

// ==================== CONFIG ====================
const TOKEN = process.env.BOT_TOKEN || '8992682542:AAGdfnNgqqemPqfjD4HzH1VlHKd3aUiWCOE';
const ADMIN_IDS = (process.env.ADMIN_IDS || '7842341917').split(',');
const PORT = process.env.PORT || 10000;
const CREDIT = 'nelzyrzz';
const VIP_LIMIT = 999999; // Unlimited VIP
const FREE_LIMIT = 999999; // Unlimited Free

const bot = new TelegramBot(TOKEN, { polling: { interval: 1000, params: { timeout: 20 } } });
const app = express();
app.use(express.json());

// ==================== DATA ====================
const DATA_DIR = './data';
if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR);
function loadJSON(f) { try { return JSON.parse(fs.readFileSync(`${DATA_DIR}/${f}.json`, 'utf-8')); } catch(e) { return null; } }
function saveJSON(f, d) { fs.writeFileSync(`${DATA_DIR}/${f}.json`, JSON.stringify(d, null, 2), 'utf-8'); }
if (!loadJSON('users')) saveJSON('users', {});
if (!loadJSON('daily')) saveJSON('daily', {});
if (!loadJSON('vipCodes')) saveJSON('vipCodes', []);
if (!loadJSON('stats')) saveJSON('stats', { totalChecked: 0, totalUsers: 0 });

// ==================== HELPERS ====================
function getToday() { return new Date().toISOString().split('T')[0]; }
function resetDaily() { const today = getToday(); const daily = loadJSON('daily'); if (daily.date !== today) { saveJSON('daily', { date: today }); return true; } return false; }
function getUserDaily(uid) { resetDaily(); const daily = loadJSON('daily'); return daily[uid] || 0; }
function addUserDaily(uid, count) { resetDaily(); const daily = loadJSON('daily'); daily[uid] = (daily[uid] || 0) + count; saveJSON('daily', daily); }
function isVip(chatId) { const users = loadJSON('users'); const u = users[String(chatId)]; return u && u.vip === true; }
function isVerified(chatId) { const users = loadJSON('users'); const u = users[String(chatId)]; return u && u.verified === true; }
function isAdmin(chatId) { return ADMIN_IDS.includes(String(chatId)); }
function getLimit(chatId) { return isVip(chatId) || isAdmin(chatId) ? VIP_LIMIT : FREE_LIMIT; }
function getBadge(chatId) { return isAdmin(chatId) ? '👑 ADMIN' : isVip(chatId) ? '💎 VIP' : isVerified(chatId) ? '✅ USER' : '⚠️ GUEST'; }

function extractField(block, regex, group = 1) { const m = block.match(regex); return m ? m[group].trim() : ''; }

function analyzeAccount(block) {
    const account = extractField(block, /^Account:\s*(.+)$/im) || block.split('\n')[0];
    const uid = extractField(block, /^UID:\s*(\S+)$/im);
    const username = extractField(block, /^Username:\s*(.+)$/im);
    const garenaShell = extractField(block, /^Garena Shell:\s*(.+)$/im) || '0';
    const email = extractField(block, /^Email:\s*(.+)$/im);
    const mobile = extractField(block, /^Mobile:\s*(.+)$/im);
    const country = extractField(block, /^Country:\s*(.+)$/im);
    const level = extractField(block, /^Account Level:\s*(.+)$/im);
    const ign = extractField(block, /^IGN:\s*(.+)$/im);
    const fbStatus = extractField(block, /^Facebook Status:\s*(.+)$/im);
    const status = extractField(block, /^Account Status:\s*(.+)$/im);
    const emailVerified = email.includes('(Verified)');
    const hasMobile = mobile && mobile !== 'N/A' && mobile.length > 5;
    const fbConnected = fbStatus === 'CONNECTED';
    const isClean = emailVerified && hasMobile && fbConnected;
    const hasCODM = level && level !== 'N/A' && parseInt(level) > 0;
    return { account, uid, username, garenaShell: parseInt(garenaShell) || 0, email, mobile, country, level: parseInt(level) || 0, ign, fbStatus, status, isClean, hasCODM, emailVerified, hasMobile, fbConnected };
}

function progressBar(pct) { const filled = Math.round(pct / 4); return '█'.repeat(Math.min(filled, 25)) + '░'.repeat(Math.max(25 - filled, 0)); }
function divider() { return '`━━━━━━━━━━━━━━━━━━━━━━━━━━━━`'; }

// ==================== COMMANDS ====================
bot.setMyCommands([
    { command: 'start', description: '🚀 Start' },
    { command: 'verify', description: '✅ Verify' },
    { command: 'getvip', description: '💎 Get VIP' },
    { command: 'activate', description: '🔓 Activate VIP' },
    { command: 'check', description: '🔍 Check account' },
    { command: 'stats', description: '📊 Stats' },
    { command: 'leaderboard', description: '🏆 Top Users' },
    { command: 'help', description: '❓ Help' }
]);

// ==================== START ====================
bot.onText(/\/start/, (msg) => {
    const chatId = msg.chat.id;
    const verified = isVerified(chatId);
    const badge = getBadge(chatId);
    const users = loadJSON('users');
    if (!users[String(chatId)]) {
        users[String(chatId)] = { userId: chatId, verified: false, vip: false, totalChecked: 0, createdAt: new Date().toISOString() };
        saveJSON('users', users);
        const stats = loadJSON('stats');
        stats.totalUsers = (stats.totalUsers || 0) + 1;
        saveJSON('stats', stats);
    }

    const m = `✨ *COMBO CLEANER ∞ UNLIMITED*\n${divider()}\n\n` +
        `👤 *Status:* ${badge}\n` +
        `🆔 *ID:* \`${chatId}\`\n` +
        `📦 *Limit:* ♾️ Unlimited\n` +
        `⏱ *Uptime:* 24/7\n\n` +
        (verified
            ? `📤 *Send .txt file* to check\n🔍 /check user:pass\n💎 /getvip — Premium\n📊 /stats\n🏆 /leaderboard`
            : `⚠️ *Verify first:* /verify\nThen unlock unlimited access!`) +
        `\n\n${divider()}\n⚡ *${CREDIT}*`;

    bot.sendMessage(chatId, m, { parse_mode: 'Markdown' });
});

// ==================== VERIFY ====================
bot.onText(/\/verify/, (msg) => {
    const chatId = msg.chat.id;
    const users = loadJSON('users');
    const uid = String(chatId);
    if (!users[uid]) users[uid] = { userId: chatId, verified: false, vip: false, totalChecked: 0, createdAt: new Date().toISOString() };
    users[uid].verified = true;
    saveJSON('users', users);
    bot.sendMessage(chatId, `${divider()}\n✅ *VERIFIED!*\n${divider()}\n\n🎉 You now have ♾️ *unlimited access!*\n\n📤 Send .txt file\n🔍 /check user:pass\n💎 /getvip`, { parse_mode: 'Markdown' });
});

// ==================== VIP SYSTEM ====================
bot.onText(/\/getvip/, (msg) => {
    const chatId = msg.chat.id;
    if (!isVerified(chatId)) return bot.sendMessage(chatId, '⚠️ /verify first');
    if (isVip(chatId)) return bot.sendMessage(chatId, `${divider()}\n💎 *ALREADY VIP*\n${divider()}\n\nYou have ♾️ unlimited access!`, { parse_mode: 'Markdown' });
    const code = crypto.randomBytes(8).toString('hex').toUpperCase();
    const vipCodes = loadJSON('vipCodes');
    vipCodes.push({ code, userId: chatId, status: 'pending', createdAt: new Date().toISOString() });
    saveJSON('vipCodes', vipCodes);
    bot.sendMessage(chatId, `${divider()}\n💎 *VIP CODE GENERATED*\n${divider()}\n\n🔑 \`${code}\`\n⏳ Status: *PENDING*\n\nAdmin notified!`, {
        parse_mode: 'Markdown',
        reply_markup: { inline_keyboard: [[{ text: '🔔 NOTIFY ADMIN', callback_data: `vipreq_${code}` }]] }
    });
    ADMIN_IDS.forEach(aid => bot.sendMessage(aid, `💎 *VIP Request*\n👤 \`${chatId}\`\n🔑 \`${code}\`\n\n/approve ${code}`));
});

bot.onText(/\/activate (.+)/, (msg, match) => {
    const chatId = msg.chat.id;
    const code = match[1].trim().toUpperCase();
    const vipCodes = loadJSON('vipCodes');
    const entry = vipCodes.find(c => c.code === code && c.status === 'approved' && c.userId === chatId);
    if (!entry) return bot.sendMessage(chatId, '❌ Invalid code.');
    const users = loadJSON('users');
    if (!users[String(chatId)]) users[String(chatId)] = { userId: chatId, verified: true, vip: false, totalChecked: 0 };
    users[String(chatId)].vip = true;
    saveJSON('users', users);
    entry.status = 'activated';
    saveJSON('vipCodes', vipCodes);
    bot.sendMessage(chatId, `${divider()}\n💎 *VIP ACTIVATED!*\n${divider()}\n\n✨ Unlimited access\n🏆 VIP badge\n⚡ Priority support\n\nWelcome to the elite!`, { parse_mode: 'Markdown' });
});

// ==================== ADMIN ====================
bot.onText(/\/approve (.+)/, (msg, match) => {
    if (!isAdmin(msg.chat.id)) return;
    const code = match[1].trim().toUpperCase();
    const vipCodes = loadJSON('vipCodes');
    const entry = vipCodes.find(c => c.code === code && c.status === 'pending');
    if (!entry) return bot.sendMessage(msg.chat.id, '❌ Not found.');
    entry.status = 'approved';
    saveJSON('vipCodes', vipCodes);
    bot.sendMessage(entry.userId, `${divider()}\n✅ *APPROVED!*\n${divider()}\n\n🔓 Activate: /activate ${code}`);
    bot.sendMessage(msg.chat.id, `✅ Approved ${code}`);
});

bot.onText(/\/broadcast (.+)/, (msg, match) => {
    if (!isAdmin(msg.chat.id)) return;
    const users = loadJSON('users');
    let sent = 0;
    for (const [uid, data] of Object.entries(users)) {
        if (data.verified) {
            bot.sendMessage(uid, `📢 *ANNOUNCEMENT*\n\n${match[1]}\n\n— ${CREDIT}`, { parse_mode: 'Markdown' }).catch(() => {});
            sent++;
        }
    }
    bot.sendMessage(msg.chat.id, `📢 Sent to ${sent} users.`);
});

// ==================== CHECK ====================
bot.onText(/\/check (.+)/, (msg, match) => {
    const chatId = msg.chat.id;
    if (!isVerified(chatId)) return bot.sendMessage(chatId, '⚠️ /verify first');
    const text = match[1];
    const acc = analyzeAccount(text.includes('Account:') ? text : `Account: ${text}\n`);
    const badge = getBadge(chatId);
    const m = `${divider()}\n🔍 *CHECK RESULT*\n${divider()}\n\n` +
        `🔑 \`${acc.account}\`\n👤 ${acc.username || 'N/A'}\n` +
        `📧 ${acc.emailVerified ? '✅ Verified' : '❌ Not Verified'}\n` +
        `📱 ${acc.hasMobile ? '✅ ' + acc.mobile : '❌ N/A'}\n` +
        `🌍 ${acc.country || 'N/A'} | 🎮 Lv.${acc.level}\n` +
        `🔒 FB: ${acc.fbConnected ? '✅ Connected' : '❌ Not'}\n` +
        `🔰 Status: ${acc.status || 'Not Clean'}\n\n` +
        `${acc.isClean ? '✨ CLEAN' : '⊘ NOT CLEAN'} | ${acc.hasCODM ? '◈ HAS CODM' : '○ NO CODM'}\n` +
        `${divider()}\n${badge} | ${CREDIT}`;
    addUserDaily(chatId, 1);
    bot.sendMessage(chatId, m, { parse_mode: 'Markdown' });
});

// ==================== STATS ====================
bot.onText(/\/stats/, (msg) => {
    const chatId = msg.chat.id;
    const used = getUserDaily(chatId);
    const users = loadJSON('users');
    const u = users[String(chatId)] || {};
    const stats = loadJSON('stats');
    bot.sendMessage(chatId, `${divider()}\n📊 *YOUR STATS*\n${divider()}\n\n📋 Today: ${used.toLocaleString()} ♾️\n📦 Total: ${(u.totalChecked || 0).toLocaleString()}\n💎 VIP: ${isVip(chatId) ? 'Yes' : 'No'}\n✅ Verified: ${isVerified(chatId) ? 'Yes' : 'No'}\n🆔 ${chatId}\n\n${divider()}\n👑 Admin: ${ADMIN_IDS.length}\n👥 Users: ${stats.totalUsers || 0}\n📦 Total Checks: ${(stats.totalChecked || 0).toLocaleString()}\n${divider()}\n${CREDIT}`, { parse_mode: 'Markdown' });
});

bot.onText(/\/leaderboard/, (msg) => {
    const users = loadJSON('users');
    const sorted = Object.entries(users)
        .filter(([_, d]) => d.verified)
        .sort((a, b) => (b[1].totalChecked || 0) - (a[1].totalChecked || 0))
        .slice(0, 10);
    let lb = `${divider()}\n🏆 *TOP 10 USERS*\n${divider()}\n\n`;
    const medals = ['🥇', '🥈', '🥉', '4️⃣', '5️⃣', '6️⃣', '7️⃣', '8️⃣', '9️⃣', '🔟'];
    sorted.forEach(([uid, data], i) => {
        const name = data.vip ? '💎 ' : '';
        lb += `${medals[i]} ${name}\`${uid}\` — ${(data.totalChecked || 0).toLocaleString()} checks\n`;
    });
    lb += `\n${divider()}\n${CREDIT}`;
    bot.sendMessage(msg.chat.id, lb, { parse_mode: 'Markdown' });
});

bot.onText(/\/help/, (msg) => {
    bot.sendMessage(msg.chat.id, `${divider()}\n❓ *HELP*\n${divider()}\n\n📤 Send .txt file — Bulk check\n🔍 /check user:pass — Single check\n💎 /getvip — VIP access\n🔓 /activate <code> — Activate VIP\n📊 /stats — Your stats\n🏆 /leaderboard — Top users\n\n♾️ *Unlimited checks*\n24/7 Online\n\n${divider()}\n${CREDIT}`, { parse_mode: 'Markdown' });
});

// ==================== CALLBACKS ====================
bot.on('callback_query', (query) => {
    if (query.data.startsWith('vipreq_')) {
        const code = query.data.replace('vipreq_', '');
        ADMIN_IDS.forEach(aid => bot.sendMessage(aid, `🔔 *Reminder*\n🔑 \`${code}\`\n/approve ${code}`));
        bot.answerCallbackQuery(query.id, { text: '✅ Reminder sent!', show_alert: true });
    }
});

// ==================== FILE HANDLER ====================
bot.on('document', async (msg) => {
    const chatId = msg.chat.id;
    if (!isVerified(chatId)) return bot.sendMessage(chatId, '⚠️ /verify first');
    if (!msg.document.file_name?.endsWith('.txt')) return bot.sendMessage(chatId, '❌ .txt only.');

    const statusMsg = await bot.sendMessage(chatId, '⏳ *Downloading...*', { parse_mode: 'Markdown' });
    try {
        const fileLink = await bot.getFileLink(msg.document.file_id);
        const response = await fetch(fileLink);
        const rawText = await response.text();
        const lines = rawText.split(/\r?\n/).map(l => l.trim()).filter(l => l.length > 5);
        const uniqueLines = [...new Set(lines)];
        const dups = lines.length - uniqueLines.length;
        const remaining = uniqueLines.length;

        await bot.editMessageText(`🧹 *CLEANING*\n\n📋 ${lines.length} lines\n✅ ${uniqueLines.length} unique\n🔄 ${dups} dups\n📦 ${remaining} to check\n\n⏳ Starting...`, { chat_id: chatId, message_id: statusMsg.message_id, parse_mode: 'Markdown' });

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
                    await bot.editMessageText(`${divider()}\n🧹 *CHECKING — ${pct}%*\n${divider()}\n${progressBar(pct)}\nChecked: ${i + 1}/${remaining}\n⚡ ${rate} acc/s | ⏱ ${mins}m ${secs}s\n${divider()}\n✔ Valid: ${valid}\n✖ Invalid: ${invalid}\n${divider()}\n✨ Clean: ${cleanCount}\n⊘ Not Clean: ${notCleanCount}\n◈ CODM: ${hasCODM}\n○ No CODM: ${noCODM}\n${divider()}\n▲ Top Lv: ${topLevel}\n◆ Top Shell: ${topShell}\n\n${CREDIT}`, { chat_id: chatId, message_id: statusMsg.message_id, parse_mode: 'Markdown' });
                } catch (e) {}
            }
        }

        addUserDaily(chatId, remaining);
        const users = loadJSON('users');
        if (users[String(chatId)]) users[String(chatId)].totalChecked = (users[String(chatId)].totalChecked || 0) + remaining;
        const stats = loadJSON('stats');
        stats.totalChecked = (stats.totalChecked || 0) + remaining;
        saveJSON('stats', stats);
        saveJSON('users', users);

        let cs = '';
        const flags = { 'PH': '🇵🇭 Philippines', 'TH': '🇹🇭 Thailand', 'SG': '🇸🇬 Singapore', 'VN': '🇻🇳 Vietnam', 'ID': '🇮🇩 Indonesia', 'MY': '🇲🇾 Malaysia', 'MM': '🇲🇲 Myanmar', 'KH': '🇰🇭 Cambodia', 'LA': '🇱🇦 Laos', 'TW': '🇹🇼 Taiwan', 'HK': '🇭🇰 Hong Kong', 'JP': '🇯🇵 Japan', 'KR': '🇰🇷 Korea', 'IN': '🇮🇳 India', 'US': '🇺🇸 USA', 'GB': '🇬🇧 UK', 'CA': '🇨🇦 Canada', 'AU': '🇦🇺 Australia', 'FR': '🇫🇷 France', 'DE': '🇩🇪 Germany', 'NL': '🇳🇱 Netherlands', 'CO': '🇨🇴 Colombia', 'SC': '🇸🇨 Seychelles', 'TM': '🇹🇲 Turkmenistan', 'GH': '🇬🇭 Ghana' };
        Object.entries(countries).sort((a, b) => b[1] - a[1]).slice(0, 10).forEach(([c, n]) => { cs += `${flags[c] || '🌍 ' + c}: ${n}\n`; });

        const elapsed = Math.floor((Date.now() - startTime) / 1000);
        const mins = Math.floor(elapsed / 60), secs = elapsed % 60;
        const badge = getBadge(chatId);

        const final = `${divider()}\n✅ *COMPLETE — ${badge}*\n${divider()}\n${progressBar(100)}\nChecked: ${remaining}/${remaining}\n⚡ ${((remaining) / Math.max(elapsed, 1)).toFixed(1)} acc/s\n⏱ ${mins}m ${secs}s\n${divider()}\n✔ Valid: ${valid}\n✖ Invalid: ${invalid}\n${divider()}\n✨ Clean: ${cleanCount}\n⊘ Not Clean: ${notCleanCount}\n◈ CODM: ${hasCODM}\n○ No CODM: ${noCODM}\n${divider()}\n▲ Top Level: ${topLevel}\n◆ Top Shell: ${topShell}\n${divider()}\n${cs}${divider()}\n⚡ ${CREDIT}`;
        await bot.editMessageText(final, { chat_id: chatId, message_id: statusMsg.message_id, parse_mode: 'Markdown' });
    } catch (e) {
        bot.editMessageText(`❌ ${e.message}`, { chat_id: chatId, message_id: statusMsg.message_id });
    }
});

// ==================== SERVER ====================
app.get('/', (req, res) => res.send(`Combo Cleaner ∞ Unlimited by ${CREDIT}`));
app.get('/ping', (req, res) => res.json({ status: 'alive', uptime: process.uptime() }));
app.listen(PORT, () => console.log(`🚀 Unlimited Bot on ${PORT}`));
console.log(`🚀 Combo Cleaner ∞ by ${CREDIT}`);
