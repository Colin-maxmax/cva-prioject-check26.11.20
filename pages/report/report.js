const api = require('../../utils/api.js');
const { formatDate } = require('../../utils/util.js');

Page({
  data: {
    loading: true,
    latest: null,
    latestRiskColor: '#2F80ED',
    trend: [],
    hasTrend: false,
    advice: '',
    error: ''
  },

  onShow() {
    const tabBar = this.getTabBar && this.getTabBar();
    if (tabBar) tabBar.sync();
    this.loadReport();
  },

  requireToken() {
    if (!api.getToken()) {
      wx.reLaunch({ url: '/pages/login/login' });
      return false;
    }
    return true;
  },

  riskColor(level) {
    if (level === '高风险') return '#D32F2F';
    if (level === '中风险') return '#ED6C02';
    if (level === '低风险') return '#2E7D32';
    return '#2F80ED';
  },

  adviceFor(level) {
    if (level === '高风险') return '建议尽快到神经内科或卒中中心就诊，进行专业评估；同时控制血压、血糖、血脂，遵医嘱用药。';
    if (level === '中风险') return '建议 3-6 个月复测一次，重点控制血压、血糖、体重，戒烟限酒，保持规律运动。';
    return '继续保持健康生活方式，定期体检，关注血压、血糖、血脂变化。';
  },

  async loadReport() {
    if (!this.requireToken()) return;
    this.setData({ loading: true, error: '' });

    let items = [];
    try {
      const data = await api.listAssessments({ limit: 20 });
      items = data.items || [];
    } catch (err) {
      if (err.code === 'UNAUTHORIZED' || err.code === 'TOKEN_EXPIRED') {
        wx.reLaunch({ url: '/pages/login/login' });
        return;
      }
      const cache = wx.getStorageSync('assessments_cache');
      items = Array.isArray(cache) ? cache : [];
      this.setData({ error: '网络异常，显示本机缓存' });
    }

    items = items.map((item) => {
      const date = item.date || item.createdAt || '';
      return {
        ...item,
        date,
        dateShort: formatDate(date),
        riskFactors: Array.isArray(item.riskFactors) ? item.riskFactors : []
      };
    });

    items.sort((a, b) => (Date.parse(b.date) || 0) - (Date.parse(a.date) || 0));

    if (items.length === 0) {
      this.setData({ loading: false, latest: null, trend: [], hasTrend: false });
      return;
    }

    const latest = items[0];
    const trend = items.slice(0, 7).reverse().flatMap(item => {
      const raw = item.probability;
      const prob = Number(raw);
      if (raw == null || String(raw).trim() === '' || !Number.isFinite(prob) || prob < 0 || prob > 100) return [];
      return [{ date: item.dateShort.slice(5), prob }];
    });

    this.setData({
      loading: false,
      latest,
      latestRiskColor: this.riskColor(latest.riskLevel),
      advice: this.adviceFor(latest.riskLevel),
      trend,
      hasTrend: trend.length > 1
    }, () => { if (this.data.hasTrend) this.drawTrend(); });
  },

  drawTrend() {
    wx.createSelectorQuery().select('.trend-canvas').boundingClientRect(rect => {
      const trend = this.data.trend;
      if (!rect || trend.length < 2) return;
      const ctx = wx.createCanvasContext('riskTrend', this);
      const left = 40, right = rect.width - 20, top = 24, bottom = rect.height - 30;
      if (right <= left || bottom <= top) return;
      const yFor = value => bottom - value / 100 * (bottom - top);
      ctx.setFontSize(10);
      ctx.setFillStyle('#526079');
      ctx.setTextAlign('right');
      for (const tick of [0, 25, 50, 75, 100]) {
        const y = yFor(tick);
        ctx.fillText(tick + '%', left - 6, y + 4);
        ctx.setStrokeStyle('#e1e9f4');
        ctx.beginPath();
        ctx.moveTo(left, y);
        ctx.lineTo(right, y);
        ctx.stroke();
      }

      const points = trend.map((item, index) => ({
        ...item,
        x: left + index * (right - left) / (trend.length - 1),
        y: yFor(item.prob)
      }));
      ctx.setStrokeStyle('#3269cc');
      ctx.setLineWidth(2);
      ctx.beginPath();
      points.forEach(({ x, y }, index) => index ? ctx.lineTo(x, y) : ctx.moveTo(x, y));
      ctx.stroke();

      ctx.setTextAlign('center');
      ctx.setFillStyle('#2454a6');
      points.forEach(({ x, y, date, prob }, index) => {
        ctx.beginPath();
        ctx.arc(x, y, 3.5, 0, 2 * Math.PI);
        ctx.fill();
        ctx.fillText(prob + '%', x, y - 9);
        if (points.length <= 4 || index === 0 || index === points.length - 1) {
          ctx.fillText(date || '—', x, bottom + 18);
        }
      });
      ctx.draw();
    }).exec();
  },

  goAssessment() {
    wx.navigateTo({ url: '/pages/assessment/assessment' });
  },

  goHistory() {
    wx.navigateTo({ url: '/pages/history/history' });
  }
});
