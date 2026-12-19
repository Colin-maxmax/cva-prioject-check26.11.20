Component({
  data: {
    active: '',
    tabs: [
  {
    "pagePath": "/pages/index/index",
    "text": "首页",
    "iconPath": "/images/tab/home.png",
    "selectedIconPath": "/images/tab/home-active.png"
  },
  {
    "pagePath": "/pages/report/report",
    "text": "报告",
    "iconPath": "/images/tab/report.png",
    "selectedIconPath": "/images/tab/report-active.png"
  },
  {
    "pagePath": "/pages/ai/ai",
    "text": "健康助手",
    "iconPath": "/images/tab/ai.png",
    "selectedIconPath": "/images/tab/ai-active.png"
  },
  {
    "pagePath": "/pages/my/my",
    "text": "我的",
    "iconPath": "/images/tab/my.png",
    "selectedIconPath": "/images/tab/my-active.png"
  }
]
  },
  methods: {
    sync() {
      const pages = getCurrentPages();
      const page = pages[pages.length - 1];
      if (page) this.setData({ active: '/' + page.route });
    },
    switchTab(event) {
      const url = event.currentTarget.dataset.url;
      if (url !== this.data.active) wx.switchTab({ url });
    }
  }
});
