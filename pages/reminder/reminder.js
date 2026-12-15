function localDate(date) {
  return [date.getFullYear(), date.getMonth() + 1, date.getDate()]
    .map(value => String(value).padStart(2, '0')).join('-');
}

Page({
  data: { today: '', date: '', time: '09:00', saving: false },

  onLoad() {
    const today = new Date();
    const tomorrow = new Date(today.getFullYear(), today.getMonth(), today.getDate() + 1);
    this.setData({ today: localDate(today), date: localDate(tomorrow) });
  },

  changeDate(event) { this.setData({ date: event.detail.value }); },
  changeTime(event) { this.setData({ time: event.detail.value }); },

  addReminder() {
    if (this.data.saving) return;
    const [year, month, day] = this.data.date.split('-').map(Number);
    const [hour, minute] = this.data.time.split(':').map(Number);
    const start = new Date(year, month - 1, day, hour, minute).getTime();
    if (!Number.isFinite(start) || start <= Date.now()) {
      wx.showToast({ title: '请选择未来的日期和时间', icon: 'none' });
      return;
    }
    if (typeof wx.addPhoneCalendar !== 'function') {
      wx.showModal({ title: '暂无法添加到日历', content: '请在手机微信中重试，或在手机日历中手动添加。', showCancel: false });
      return;
    }
    this.setData({ saving: true });
    wx.addPhoneCalendar({
      title: '复测提醒',
      startTime: Math.floor(start / 1000),
      alarm: true,
      alarmOffset: 0,
      success: () => wx.showToast({ title: '已添加到日历', icon: 'success' }),
      fail: () => wx.showModal({
        title: '日历提醒未添加',
        content: '如未取消操作，请检查微信的日历权限，也可以在手机日历中手动添加。',
        showCancel: false
      }),
      complete: () => this.setData({ saving: false })
    });
  }
});
