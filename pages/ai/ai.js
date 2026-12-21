const api = require('../../utils/api.js');
const tts = require('../../utils/tts.js');

const QUICK_QUESTIONS = [
  '根据我的情况，平时要注意什么？',
  '饮食上应该怎么安排？',
  '多久复查一次比较合适？'
];

const MAX_SESSIONS = 30;

function nowTime() {
  const d = new Date();
  const pad = (n) => (n < 10 ? '0' + n : String(n));
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function formatStamp(ts) {
  if (!ts) return '';
  const d = new Date(ts);
  const pad = (n) => (n < 10 ? '0' + n : String(n));
  return `${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function storageKey() {
  const user = api.getUser() || {};
  return `ai_chat_sessions_${user.id || user.username || 'anon'}`;
}

function readFileBase64(filePath) {
  return new Promise((resolve, reject) => {
    wx.getFileSystemManager().readFile({
      filePath,
      encoding: 'base64',
      success: (res) => resolve(res.data),
      fail: () => reject(new Error('读取录音失败'))
    });
  });
}

Page({
  data: {
    messages: [],
    input: '',
    sending: false,
    typing: false,
    scrollTo: '',
    quickQuestions: QUICK_QUESTIONS,
    showQuick: true,
    sessions: [],
    currentId: '',
    showDrawer: false,
    recording: false,
    recognizing: false,
    voiceMode: false,
    autoSpeak: false,
    speakingId: ''
  },

  onLoad() {
    this.sessions = this.loadSessions();
    this.syncSessionList();
    this.initRecorder();
    try {
      const saved = wx.getStorageSync('ai_auto_speak');
      if (saved === '1') this.setData({ autoSpeak: true });
    } catch (err) {
      // 读取失败按关闭处理
    }
    this.openOrCreate();
  },

  onShow() {
    const tabBar = this.getTabBar && this.getTabBar();
    if (tabBar) tabBar.sync();
    if (!api.getToken()) {
      wx.reLaunch({ url: '/pages/login/login' });
    }
  },

  onHide() {
    this.cancelRecord();
    tts.stop();
    if (this.data.speakingId) this.setData({ speakingId: '' });
  },

  onUnload() {
    this._unloaded = true;
    if (this.typingTimer) {
      clearInterval(this.typingTimer);
      this.typingTimer = null;
    }
    this.cancelRecord();
    tts.stop();
    this.snapshotCurrent();
    if (this.current) {
      const list = (this.sessions || []).map((s) => (s.id === this.current.id ? this.current : s));
      try {
        wx.setStorageSync(storageKey(), list);
      } catch (err) {
        // 退出时保存失败不影响使用
      }
    }
  },

  /* ---------- 存储 ---------- */

  loadSessions() {
    try {
      const raw = wx.getStorageSync(storageKey());
      return Array.isArray(raw) ? raw : [];
    } catch (err) {
      return [];
    }
  },

  saveLocal(list) {
    this.sessions = list;
    try {
      wx.setStorageSync(storageKey(), list);
    } catch (err) {
      // 存储失败不影响当前会话
    }
    this.syncSessionList();
  },

  syncSessionList() {
    const view = (this.sessions || []).map((s) => ({
      id: s.id,
      title: s.title || '新对话',
      updatedText: formatStamp(s.updatedAt)
    }));
    this.setData({ sessions: view });
  },

  persist() {
    if (!this.current) return;
    const list = (this.sessions || []).map((s) => (s.id === this.current.id ? this.current : s));
    this.saveLocal(list);
  },

  snapshotCurrent() {
    if (!this.current) return;
    this.current.messages = this.data.messages.map((m) => ({
      id: m.id,
      role: m.role,
      content: m.content,
      time: m.time
    }));
  },

  /* ---------- 会话 ---------- */

  openOrCreate() {
    const list = this.sessions || [];
    if (list.length) {
      this.openById(list[0].id);
      return;
    }
    this.startNew();
  },

  startNew() {
    this.cancelRecord();
    this.stopSpeaking();
    const session = {
      id: `s_${Date.now()}`,
      title: '新对话',
      createdAt: Date.now(),
      updatedAt: Date.now(),
      messages: []
    };
    this.current = session;
    this.saveLocal([session].concat(this.sessions || []).slice(0, MAX_SESSIONS));
    this.setData({
      currentId: session.id,
      messages: [],
      input: '',
      showQuick: true,
      showDrawer: false,
      scrollTo: ''
    });
  },

  openById(id) {
    this.cancelRecord();
    this.stopSpeaking();
    const session = (this.sessions || []).find((s) => s.id === id);
    if (!session) {
      this.startNew();
      return;
    }
    this.current = session;
    const messages = (session.messages || []).map((m) => Object.assign({}, m));
    this.setData({
      currentId: session.id,
      messages,
      showQuick: messages.length === 0,
      showDrawer: false,
      scrollTo: messages.length ? 'msg-bottom' : ''
    });
  },

  toggleDrawer() {
    this.setData({ showDrawer: !this.data.showDrawer });
  },

  closeDrawer() {
    this.setData({ showDrawer: false });
  },

  noop() {},

  newChat() {
    this.snapshotCurrent();
    this.persist();
    // 当前会话还是空的，直接复用，避免产生大量空记录
    if (this.current && (this.data.messages || []).length === 0) {
      this.setData({ showDrawer: false, input: '', showQuick: true });
      return;
    }
    this.startNew();
  },

  openSession(e) {
    this.snapshotCurrent();
    this.persist();
    this.openById(e.currentTarget.dataset.id);
  },

  deleteSession(e) {
    const id = e.currentTarget.dataset.id;
    wx.showModal({
      title: '删除对话',
      content: '确定删除这条对话记录吗？删除后无法恢复。',
      success: (res) => {
        if (!res.confirm) return;
        const list = (this.sessions || []).filter((s) => s.id !== id);
        this.saveLocal(list);
        if (this.data.currentId === id) {
          if (list.length) this.openById(list[0].id);
          else this.startNew();
        }
      }
    });
  },

  /* ---------- 输入与提问 ---------- */

  initRecorder() {
    if (!wx.getRecorderManager) {
      this.recorder = null;
      return;
    }
    const manager = wx.getRecorderManager();
    this.recorder = manager;

    manager.onStart(() => {
      if (this._unloaded) return;
      // 手指已经松开（或已取消）才启动成功，立即停掉
      if (!this._holding) {
        this._discardRecord = true;
        try { this.recorder.stop(); } catch (err) { /* ignore */ }
        return;
      }
      this.setData({ recording: true });
    });

    manager.onStop((res) => {
      const discard = this._discardRecord;
      this._discardRecord = false;
      if (this._unloaded) return;
      this.setData({ recording: false });
      if (discard) return;
      const filePath = res && res.tempFilePath;
      const duration = (res && res.duration) || 0;
      if (!filePath || (duration && duration < 500)) {
        wx.showToast({ title: '说话时间太短', icon: 'none' });
        return;
      }
      this.recognizeFile(filePath);
    });

    manager.onError((err) => {
      this._holding = false;
      this._discardRecord = false;
      if (this._unloaded) return;
      this.setData({ recording: false, recognizing: false });
      const msg = (err && err.errMsg) || '';
      if (/auth|deny|permission/i.test(msg)) {
        this._recordAuthorized = false;
        wx.showModal({
          title: '需要麦克风权限',
          content: '语音输入需要使用麦克风，请在设置中允许。',
          confirmText: '去设置',
          success: (r) => { if (r.confirm) wx.openSetting(); }
        });
      } else {
        wx.showToast({ title: '录音失败，请重试', icon: 'none' });
      }
    });
  },

  async recognizeFile(filePath) {
    this.setData({ recognizing: true });
    try {
      const base64 = await readFileBase64(filePath);
      const result = await api.asr({ audio: base64, format: 'mp3' });
      const text = ((result && result.text) || '').trim();
      if (this._unloaded) return;
      if (!text) {
        wx.showToast({ title: '没听清，请再说一次', icon: 'none' });
        return;
      }
      this.send(text);
    } catch (err) {
      if (this._unloaded) return;
      if (err.code === 'UNAUTHORIZED' || err.code === 'TOKEN_EXPIRED') {
        wx.reLaunch({ url: '/pages/login/login' });
        return;
      }
      wx.showModal({
        title: '语音识别失败',
        content: (err && err.message) || '请稍后重试',
        showCancel: false
      });
    } finally {
      try { wx.getFileSystemManager().unlink({ filePath }); } catch (err) { /* ignore */ }
      if (!this._unloaded) this.setData({ recognizing: false });
    }
  },

  showRecordAuthModal() {
    wx.showModal({
      title: '需要麦克风权限',
      content: '语音输入需要使用麦克风，请在设置中允许。',
      confirmText: '去设置',
      success: (r) => { if (r.confirm) wx.openSetting(); }
    });
  },

  toggleVoiceMode() {
    if (this.data.sending || this.data.typing || this.data.recognizing) {
      wx.showToast({ title: '请稍候再试', icon: 'none' });
      return;
    }
    if (this.data.recording) this.cancelRecord();
    this.stopSpeaking();
    this.setData({ voiceMode: !this.data.voiceMode });
  },

  startRecording() {
    if (!this.recorder || this.data.recording || this.data.recognizing) return;
    this._discardRecord = false;
    this.recorder.start({
      duration: 30000,
      sampleRate: 16000,
      numberOfChannels: 1,
      encodeBitRate: 48000,
      format: 'mp3'
    });
  },

  onHoldStart() {
    if (this.data.sending || this.data.typing || this.data.recognizing) {
      wx.showToast({ title: '请稍候再试', icon: 'none' });
      return;
    }
    if (!this.recorder) {
      wx.showToast({ title: '当前环境不支持录音', icon: 'none' });
      return;
    }
    if (this.data.recording) return;
    this._holding = true;
    this.stopSpeaking();
    if (this._recordAuthorized) {
      this.startRecording();
      return;
    }
    wx.getSetting({
      success: (res) => {
        if (!this._holding) return;
        const authorized = res.authSetting && res.authSetting['scope.record'];
        if (authorized === true) {
          this._recordAuthorized = true;
          this.startRecording();
          return;
        }
        if (authorized === undefined) {
          wx.authorize({
            scope: 'scope.record',
            success: () => {
              this._recordAuthorized = true;
              wx.showToast({ title: '麦克风已授权，请按住说话', icon: 'none' });
            },
            fail: () => this.showRecordAuthModal()
          });
          return;
        }
        this.showRecordAuthModal();
      },
      fail: () => {
        if (this._holding) this.startRecording();
      }
    });
  },

  onHoldEnd() {
    this._holding = false;
    if (!this.data.recording || !this.recorder) return;
    try { this.recorder.stop(); } catch (err) { /* ignore */ }
  },

  onHoldCancel() {
    this._holding = false;
    this.cancelRecord();
  },

  cancelRecord() {
    this._holding = false;
    if (!this.data.recording || !this.recorder) return;
    this._discardRecord = true;
    try { this.recorder.stop(); } catch (err) { /* ignore */ }
  },

  stopSpeaking() {
    tts.stop();
    if (this.data.speakingId) this.setData({ speakingId: '' });
  },

  playText(id, text) {
    this.stopSpeaking();
    this.setData({ speakingId: id });
    tts.speak(text, {
      onEnd: () => {
        if (this.data.speakingId === id) this.setData({ speakingId: '' });
      }
    }).catch((err) => {
      if (this.data.speakingId === id) this.setData({ speakingId: '' });
      wx.showToast({ title: (err && err.message) || '播报失败', icon: 'none' });
    });
  },

  toggleAutoSpeak() {
    const next = !this.data.autoSpeak;
    this.setData({ autoSpeak: next });
    try {
      wx.setStorageSync('ai_auto_speak', next ? '1' : '0');
    } catch (err) {
      // 保存失败不影响本次使用
    }
    if (!next) this.stopSpeaking();
    wx.showToast({ title: next ? '已开启自动播报' : '已关闭自动播报', icon: 'none' });
  },

  speakMessage(e) {
    const id = e.currentTarget.dataset.id;
    const msg = (this.data.messages || []).find((m) => m.id === id);
    if (!msg || !msg.content) return;
    if (this.data.speakingId === id) {
      this.stopSpeaking();
      return;
    }
    this.cancelRecord();
    this.playText(id, msg.content);
  },

  goSupport() {
    wx.navigateTo({ url: '/pages/support/support' });
  },

  onInput(e) {
    this.setData({ input: e.detail.value });
  },

  onQuickAsk(e) {
    this.send(e.currentTarget.dataset.q);
  },

  onSend() {
    this.send(this.data.input);
  },

  nextAnchor() {
    this._anchor = this._anchor === 'msg-bottom-2' ? 'msg-bottom' : 'msg-bottom-2';
    return this._anchor;
  },

  typeOut(id, fullText) {
    return new Promise((resolve) => {
      const total = fullText.length;
      let shown = 0;
      const step = 2;

      if (this.typingTimer) clearInterval(this.typingTimer);

      this.typingTimer = setInterval(() => {
        shown = Math.min(total, shown + step);
        const done = shown >= total;
        const messages = this.data.messages.map((m) => (
          m.id === id
            ? Object.assign({}, m, { content: fullText.slice(0, shown), typing: !done })
            : m
        ));
        this.setData({ messages, scrollTo: this.nextAnchor() });

        if (done) {
          clearInterval(this.typingTimer);
          this.typingTimer = null;
          resolve();
        }
      }, 35);
    });
  },

  async send(raw) {
    if (this.data.sending || this.data.typing) return;
    const question = String(raw || '').trim();
    if (!question) {
      wx.showToast({ title: '请输入问题', icon: 'none' });
      return;
    }

    this.cancelRecord();
    this.stopSpeaking();

    // 带上最近几条对话，让模型能联系上下文
    const history = this.data.messages
      .filter((m) => m.content)
      .slice(-10)
      .map((m) => ({
        role: m.role === 'user' ? 'user' : 'assistant',
        content: m.content
      }));

    const userMessage = {
      id: `u_${Date.now()}`,
      role: 'user',
      content: question,
      time: nowTime()
    };

    const messages = this.data.messages.concat(userMessage);
    this.setData({
      messages,
      input: '',
      sending: true,
      showQuick: false,
      scrollTo: 'msg-bottom'
    });

    // 先把提问存下来，避免中途退出丢失
    this.snapshotCurrent();
    if (this.current && this.current.title === '新对话' && messages.length === 1) {
      this.current.title = question.slice(0, 16);
    }
    this.persist();

    try {
      const res = await api.aiChat({ question, history });
      const answer = (res && res.answer) || '抱歉，暂时没有获取到回答。';
      const aiId = `a_${Date.now()}`;

      this.setData({
        messages: this.data.messages.concat({
          id: aiId,
          role: 'ai',
          content: '',
          time: nowTime(),
          typing: true
        }),
        sending: false,
        typing: true,
        scrollTo: 'msg-bottom'
      });

      if (this.data.autoSpeak) this.playText(aiId, answer);

      await this.typeOut(aiId, answer);
      this.setData({ typing: false });

      this.snapshotCurrent();
      this.persist();
    } catch (err) {
      this.setData({ sending: false, typing: false });
      if (err.code === 'UNAUTHORIZED' || err.code === 'TOKEN_EXPIRED') {
        wx.reLaunch({ url: '/pages/login/login' });
        return;
      }
      wx.showModal({
        title: '提问失败',
        content: err.message || '网络异常，请稍后重试',
        showCancel: false
      });
    }
  }
});
