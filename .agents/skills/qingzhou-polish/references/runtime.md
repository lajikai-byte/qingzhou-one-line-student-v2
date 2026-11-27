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
| `QZMotion.createCueTrack()` | 一个事件带动两三层物件 | 返回 `{play(cues), cancel()}`。再播会取消旧组；隐藏页面或启用减少动态效果会结束本组并显示最终状态。 |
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

## 把多个动作编成一次操作

`at` 是相对同一次操作的毫秒数，省略就是同时开始。优先动画 transform、opacity。每个元素保留一个变换责任：定位交给外层，掀、抽或压印交给内层。让 CSS / DOM 预先表示开和合的最终画面。播放中断也能回到当前状态。

```js
const track = QZMotion.createCueTrack();
function setOpen(open) {
  track.cancel();
  stage.classList.toggle('is-open', open);
  button.setAttribute('aria-expanded', String(open));
  letter.hidden = !open;
  if (!open) return;
  track.play([
    {el: flap, at: 0, duration: 250,
      frames: [{transform:'rotateX(0deg)'}, {transform:'rotateX(180deg)'}]},
    {el: sheet, at: 90, duration: 380,
      frames: [{transform:'translateY(34px)'}, {transform:'none'}]},
    {el: ink, at: 310, duration: 150,
      frames: [{opacity:.2, transform:'scale(1.12)'}, {opacity:1, transform:'none'}]}
  ]);
}
```

示例中的 `flap` 以封口折线为旋转轴，静态样式 `.is-open .lid { transform: rotateX(180deg) }` 保留开态。纸张的容器为 `letter`，移动的内层为 `sheet`。章的静态倾角放在 `ink` 的子元素上。变量绑定到作品自己的实际元素。未加载 WAAPI 或偏好减少动态效果时保持最终画面。`play` 返回 Promise：自然完成或无需播放为 true，被取消或无效关键帧为 false；业务状态不需要等待这个值。

## 可直接复用的材质细节

- `.qz-paper-hinge` 把旋转轴贴住折线。`--qz-hinge` 默认 `50% 0`，翻书可改为 `0 50%`。
- `.qz-imprint` 是随内容大小排版的双线印记，用 `--qz-ink`、`--qz-mark-angle` 匹配作品。文字取自本次结果，如「已投递」或实际站名。
- `.qz-tally` 的直接子节点使用 `data-filled="true|false"`。由真实收集数、命中数或完成数填充；可调 `--qz-slot-size`、`--qz-slot-radius`。另有可读数值时把装饰格设为 `aria-hidden="true"`。

只选题材能解释的细节。现有按钮、图形和状态仍可以自己绘制。
