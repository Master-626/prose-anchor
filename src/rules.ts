export type Language = 'en' | 'zh'
export const categories = ['stock', 'transition', 'ending', 'filler', 'punctuation', 'intensifier'] as const
export type Category = typeof categories[number]
export type Rule = {
  id: string
  category: Category
  language: Language
  pattern: RegExp
  explanation: string
  suggestion: string
  weight: number
}
function rule(language: Language, id: string, category: Category, pattern: RegExp,
  explanation: string, suggestion: string, weight = 2): Rule {
  return { language, id, category, pattern, explanation, suggestion, weight }
}

export const rules = [
  rule('en', 'en-scene', 'stock', /\bin today['’]s (?:fast[- ]paced|rapidly changing) world\b/gi, 'The opening sets a scene almost any draft could use.', 'Open with the specific situation.', 3),
  rule('en', 'en-delve', 'stock', /\b(?:delve into|unlock the potential of|game[- ]changer|ever[- ]evolving landscape)\b/gi, 'The phrase is less precise than the action it describes.', 'Name the action or outcome.', 3),
  rule('en', 'en-note', 'stock', /\b(?:it['’]s|it is) (?:important|worthwhile) to note(?: that)?\b/gi, 'This preface delays the point.', 'State the point directly.'),
  rule('en', 'en-list', 'transition', /\b(?:firstly|secondly|thirdly|moreover|furthermore|last but not least)\b/gi, 'Repeated signposts can make the argument read like a template.', 'Keep only transitions that clarify a relationship.'),
  rule('en', 'en-wrap', 'ending', /(?:^|(?<=[.!?\n])\s*)(?:in conclusion|overall|to sum up|in summary)(?=[,\s]|$)/gim, 'This signals a recap that may repeat the draft.', 'End on a takeaway, or remove the recap.'),
  rule('en', 'en-purpose', 'filler', /\b(?:in order to|due to the fact that|at this point in time)\b/gi, 'Extra words obscure a simple connection.', 'Try “to”, “because”, or “now”.'),
  rule('en', 'en-hedge', 'filler', /\b(?:to some extent|it could be argued that|somewhat)\b/gi, 'The hedge leaves the uncertainty vague.', 'State the limit precisely when it matters.'),
  rule('en', 'en-emphasis', 'intensifier', /\b(?:very|really|incredibly|extremely|truly|highly)\b/gi, 'The modifier adds emphasis without detail.', 'Use a more specific word or omit the modifier.', 1),
  rule('en', 'en-frame', 'punctuation', /\bit['’]s not [^.!?\n]{1,75}?[,;—]\s*it['’]s\s+[^.!?\n]+/gi, 'A stock contrast can crowd out the direct point.', 'Lead with what you mean.'),
  rule('zh', 'zh-scene', 'stock', /在当今[^，。！？\n]{0,18}的时代/gu, '这个开场适用于很多主题，缺少具体背景。', '直接写与主题相关的变化。', 3),
  rule('zh', 'zh-stock', 'stock', /值得注意的是|赋能|注入新的活力|开启新篇章|不容忽视的是/gu, '套话没有交代具体行动或结果。', '说明谁做了什么，产生了什么结果。'),
  rule('zh', 'zh-list', 'transition', /首先|其次|再者|此外|最后但同样重要的是/gu, '连续的连接词容易让行文显得机械。', '只保留能说明逻辑关系的连接词。'),
  rule('zh', 'zh-wrap', 'ending', /总而言之|综上所述|总的来说|概而言之/gu, '总结语可能只是在重复前文。', '保留具体结论，删去重复内容。'),
  rule('zh', 'zh-action', 'filler', /进行(?=分析|讨论|研究|评估|测试|调查|说明|比较|优化|处理|改进|调整|总结|交流|验证|整理|规划|部署|检查|沟通|审查|更新|开发|审核|修复|修改|培训|访谈|实施|监测)/gu, '“进行”让后面的动作显得拖沓。', '直接使用后面的动词。'),
  rule('zh', 'zh-hedge', 'filler', /(?:在)?一定程度上|某种意义上|从某种角度来看/gu, '含糊的限定没有说明适用范围。', '需要限定时，写明具体条件。'),
  rule('zh', 'zh-emphasis', 'intensifier', /非常|极其|十分|特别显著|无比/gu, '程度副词增强语气，但没有提供细节。', '用具体变化或事实表达程度。', 1),
  rule('zh', 'zh-frame', 'punctuation', /(?:这)?不是[^，。！？\n]{1,40}，而是[^。！？\n]+/gu, '固定的对比句式可能掩盖重点。', '直接说明要表达的内容。'),
  ...(['en', 'zh'] as const).flatMap((lang) => {
    const zh = lang === 'zh'
    return [
      rule(lang, lang + '-dash', 'punctuation', /—{1,2}/gu,
        zh ? '多处破折号会打断阅读。' : 'Repeated em dashes can interrupt the reading rhythm.',
        zh ? '考虑拆句或使用逗号。' : 'Try a sentence break or a comma.', 1),
      rule(lang, lang + '-bold', 'punctuation', /\*\*[^*\n]+\*\*|__[^_\n]+__/gu,
        zh ? '多处加粗会削弱真正的重点。' : 'Frequent bold spans compete for attention.',
        zh ? '只强调最重要的内容。' : 'Reserve emphasis for the key point.', 1),
      rule(lang, lang + '-emoji', 'punctuation', /^[ \t]*(?:[-*][ \t]+)?\p{Extended_Pictographic}(?:\uFE0F|\u200D\p{Extended_Pictographic})*[ \t]+/gmu,
        zh ? '表情符号作项目符号可能分散注意力。' : 'Emoji bullets may distract from the list.',
        zh ? '试试普通项目符号。' : 'Try a plain list marker.'),
    ]
  }),
]
