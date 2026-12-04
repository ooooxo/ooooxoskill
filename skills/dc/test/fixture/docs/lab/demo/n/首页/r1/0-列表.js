export default {
  name: "列表", thesis: "数字在标题下面，动作排成一行",
  render: (p, { data, ui, use, kit }) => `
    <h1>你好，${data.user.name}</h1>
    <div class="cnt" data-key="cnt">点了 ${data.count} 次 ${use("徽章", { label: data.count > 2 ? "热" : "新" })}</div>
    <input data-bind="draft" value="${ui.draft ?? ""}" placeholder="写点什么">
    <div class="acts">
      ${kit.按钮({ text: "+1", attr: 'data-act="inc"' })}
      <button class="go" data-go="详情">去详情</button>
      <button class="share" data-sheet="分享">分享</button>
    </div>`,
  on: { inc: (p, { data }) => { data.count++; } },
};
