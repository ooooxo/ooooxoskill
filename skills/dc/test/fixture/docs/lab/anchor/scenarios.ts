// anchor.sh 用：同一份清单，「插一行」「删一行」模拟 agent 改版后再开
export default [
  { from: "原样", data: { items: ["苹果", "香蕉", "樱桃", "葡萄"] } },
  { from: "插一行", data: { items: ["苹果", "新来的", "香蕉", "樱桃", "葡萄"] } },
  { from: "删一行", data: { items: ["苹果", "香蕉", "葡萄"] } },
];
