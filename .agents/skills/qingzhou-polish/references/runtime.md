# 可内联的动效积木

素材目录 `assets/qz-motion.js` 和 `assets/qz-motion.css`。不依赖框架、服务器、外部文件或 Node 包。需要时可整包用，也可以只写对应的简短 CSS。工作区之外的素材绝不要成为作品运行时依赖。

## 用在新单文件作品

在 `<head>` 放 `<!-- QZ:MOTION:CSS -->`。在自己的应用脚本前放 `<!-- QZ:MOTION:JS -->`，两个标记各一次。用 `python3 /绝对路径/到技能目录/scripts/embed_motion.py /绝对路径/到项目/index.html` 注入。脚本只改指定 HTML，有任何标记错误时原文件不变。没有 Python，就按同一位置手动内联 `<style>` 和 `<script>`。已内联的成品不要重复嵌入。

## API

| API | 适合什么时候 | 重要约定 |
| --- | --- | --- |
| `QZMotion.reveal(el, { x, y, fromScale, duration, delay })` | 信纸、面板、结果露出来 | 先把元素设为可显示。积木不切换 `hidden`。参数单位 px、ms。 |
| `QZMotion.impact(el, { strength, duration })` | 接住、碰到、点亮 | 安装在一个没有自己的变换动画的内层。`strength` 为 0 至 1。 |
| `QZMotion.counter(el, to, { from, duration, format })` | 装饰数字过渡 | 动画随重复调用替换。实际分数和状态先更新。不要拿高频滚动数字做实时读屏播报。 |
| `QZMotion.createBurstField(canvas, { maxParticles, pixelRatio })` | 局部火花、纸屑、反馈点、试验台 | 给 Canvas 明确可测量的 CSS 尺寸，配 `qz-fx-layer` 时父层要有定位。把它标为 `aria-hidden`。 |
| `QZMotion.reduced()` | 判断要不要播放其它位移 | 读取当前系统偏好。仍以产品功能结果为准。 |
| CSS `qz-press` | 轻量按压反馈与可见焦点 | 用在真实按钮或相应交互控件。可覆写 `--qz-focus`。 |

动画方法返回一个 Promise，`true` 表示完成或无需播放，`false` 表示被新动画替换。通常不需要等待它。元素有自身位移、缩放、旋转时，给效果一个内层包装元素，别让两个动画争同一个 transform。

```js
const field = QZMotion.createBurstField(document.querySelector('.qz-fx-layer'), {
  maxParticles: 130
})
field.burstAtElement(scoreMark, {
  colors: ['#ffd579', '#e9fff0'],
  mode: 'spark',
  count: 20
})
// PointerEvent 坐标是视口坐标。
field.burstAtClient(event.clientX, event.clientY, { mode: 'confetti' })
// Canvas 局部坐标是 CSS 像素。
field.burst(20, 40, { mode: 'star', count: 13, speed: 135 })
// 重置关卡时 field.clear()。画布卸载时 field.destroy()。
```

粒子自清理，坐标按显示尺寸换算，画布默认不接收指针。创建失败时积分、屏显和按钮逻辑仍不应受影响。对全屏效果，可以把 Canvas 作为艺术层，额外用其容器收集点击。减少动态效果时爆点不播放，应用自己用静态状态承接。
