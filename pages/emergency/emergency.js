const hostedVideo = 'cloud://significant-donkey-d5cfzd9b35604.7369-significant-donkey-d5cfzd9b35604-1419360854/first-aid.mp4';

Page({
  data: { videoSrc: '', videoLoading: false, videoError: '' },

  playVideo() {
    if (this.data.videoLoading) return;
    this.setData({ videoLoading: true, videoError: '' });
    if (hostedVideo.startsWith('cloud://')) {
      if (!wx.cloud) {
        this.showVideoError(new Error('当前环境不支持云存储'));
        return;
      }
      wx.cloud.getTempFileURL({
        fileList: [hostedVideo],
        success: ({ fileList }) => {
          const url = fileList && fileList[0] && fileList[0].tempFileURL;
          if (url) this.setData({ videoSrc: url, videoLoading: false });
          else this.showVideoError(new Error('获取云端视频地址失败'));
        },
        fail: error => this.showVideoError(error)
      });
      return;
    }
    if (hostedVideo.startsWith('https://')) {
      this.setData({ videoSrc: hostedVideo, videoLoading: false });
      return;
    }
    this.showVideoError(new Error('视频地址配置无效'));
  },

  showVideoError(error) {
    console.warn('急救视频加载失败', error.detail || error);
    this.setData({ videoSrc: '', videoLoading: false, videoError: '视频暂时无法播放，请重试。' });
  }
});
