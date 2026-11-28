const hospitals = require('./hospital-data');

Page({
  data: {
    latitude: 24.7929,
    longitude: 113.5907,
    markers: hospitals.map(({ id, latitude, longitude }) => ({
      id,
      latitude,
      longitude,
      iconPath: '/images/hospital-pin.png',
      width: 24,
      height: 32
    })),
    selectedHospital: null
  },

  onMarkerTap(event) {
    const hospital = hospitals.find(({ id }) => id === Number(event.detail.markerId));
    if (hospital) {
      this.setData({ selectedHospital: hospital });
    }
  }
});
