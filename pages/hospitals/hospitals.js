const hospitals = require('./hospital-data');

function distanceKm(start, end) {
  const radians = Math.PI / 180;
  const lat = (end.latitude - start.latitude) * radians;
  const lng = (end.longitude - start.longitude) * radians;
  const a = Math.sin(lat / 2) ** 2 + Math.sin(lng / 2) ** 2 *
    Math.cos(start.latitude * radians) * Math.cos(end.latitude * radians);
  return 12742 * Math.asin(Math.sqrt(Math.min(1, a)));
}

Page({
  data: {
    latitude: 23.4,
    longitude: 113.45,
    scale: 6,
    filters: ['全部', '二甲', '三甲'],
    grade: '全部',
    locating: false,
    locationMessage: '',
    locationDenied: false,
    hospitals: [],
    markers: [],
    selectedHospital: null
  },

  onLoad() {
    this.updateHospitals();
  },

  updateHospitals(changes = {}) {
    const grade = changes.grade || this.data.grade;
    const visible = hospitals
      .filter(hospital => grade === '全部' || hospital.grade === grade)
      .map(hospital => {
        if (!this.position) return hospital;
        const distance = distanceKm(this.position, hospital);
        return { ...hospital, distance, distanceLabel: distance.toFixed(1) + ' 公里' };
      });
    if (this.position) visible.sort((a, b) => a.distance - b.distance);
    const markers = visible.map(({ id, latitude, longitude }) => ({
      id,
      latitude,
      longitude,
      iconPath: '/images/hospital-pin.png',
      width: 24,
      height: 32
    }));
    const selected = this.data.selectedHospital;
    this.setData({
      ...changes,
      hospitals: visible,
      markers,
      selectedHospital: selected ? visible.find(h => h.id === selected.id) || null : null
    });
  },

  onFilterTap(event) {
    this.updateHospitals({ grade: event.currentTarget.dataset.grade });
  },

  locate() {
    if (this.data.locating) return;
    this.setData({ locating: true, locationMessage: '', locationDenied: false });
    wx.getLocation({
      type: 'gcj02',
      success: ({ latitude, longitude }) => {
        this.position = { latitude, longitude };
        this.updateHospitals({ latitude, longitude, scale: 12, locating: false });
        wx.createMapContext('hospitalMap', this).moveToLocation({ latitude, longitude });
      },
      fail: () => {
        this.setData({ locationMessage: this.position
          ? '本次定位失败，继续按上次位置排序'
          : '暂时无法获取位置，仍可浏览广东省已收录院区' });
        wx.getSetting({
          success: ({ authSetting }) => {
            this.setData({ locationDenied: authSetting['scope.userLocation'] === false });
          },
          complete: () => this.setData({ locating: false })
        });
      }
    });
  },

  openLocationSettings() {
    wx.openSetting({
      success: ({ authSetting }) => {
        if (authSetting['scope.userLocation']) this.locate();
      }
    });
  },

  onMarkerTap(event) {
    this.selectHospital(event.detail.markerId);
  },

  onHospitalTap(event) {
    this.selectHospital(event.currentTarget.dataset.id, () => {
      wx.pageScrollTo({ selector: '#hospitalDetail', duration: 200 });
    });
  },

  selectHospital(id, onRendered) {
    const hospital = this.data.hospitals.find(item => item.id === Number(id));
    if (hospital) {
      this.setData({ selectedHospital: hospital }, onRendered);
    }
  },

  openNavigation() {
    const hospital = this.data.selectedHospital;
    if (!hospital) return;
    const { latitude, longitude, name, address } = hospital;
    wx.openLocation({
      latitude, longitude, name, address, scale: 16,
      fail: () => wx.showToast({ title: '无法打开地图，请稍后重试', icon: 'none' })
    });
  }
});
