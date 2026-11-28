// 传入 GCJ-02 坐标，返回腾讯位置服务的地址解析结果。
function reverseGeocode(latitude, longitude, key) {
  return new Promise((resolve, reject) => {
    wx.request({
      url: 'https://apis.map.qq.com/ws/geocoder/v1/',
      data: { key, location: `${latitude},${longitude}` },
      timeout: 10000,
      success({ statusCode, data }) {
        if (statusCode === 200 && data && data.status === 0 && data.result) {
          resolve(data.result);
          return;
        }
        reject(new Error((data && data.message) || `腾讯位置服务请求失败（HTTP ${statusCode}）`));
      },
      fail({ errMsg }) {
        reject(new Error(errMsg || '腾讯位置服务网络请求失败'));
      }
    });
  });
}

module.exports = { reverseGeocode };
