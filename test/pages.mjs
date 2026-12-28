// Made-up Hacker News pages, with the site's own markup and security rules.
export const RULES = {
  "content-security-policy":
    "default-src 'self'; script-src 'self' 'unsafe-inline' https://www.google.com/recaptcha/ https://www.gstatic.com/recaptcha/ https://cdnjs.cloudflare.com/; frame-src 'self' https://www.google.com/recaptcha/; style-src 'self' 'unsafe-inline'; img-src 'self' https://account.ycombinator.com; frame-ancestors 'self'",
};
export const ITEM = "https://news.ycombinator.com/item?id=100";

const vote = (id, voted) =>
  `<td valign="top" class="votelinks"><center><a id='up_${id}' class='clicky${voted ? " nosee" : ""}' href='vote?id=${id}&amp;how=up'><div class='votearrow' title='upvote'></div></a></center></td>`;

export const comment = ({ id, by, depth = 0, text, shade = "c00", fresh, voted, age = "3 hours ago" }) => `
<tr class="athing comtr" id="${id}"><td><table border="0"><tr><td class="ind" indent="${depth}"><img src="s.gif" height="1" width="${depth * 40}"></td>${by ? vote(id, voted) : "<td></td>"}<td class="default"><div style="margin-top:2px; margin-bottom:-10px;"><span class="comhead">${by ? `<a href="user?id=${by}">${fresh ? `<font color="#3c963c">${by}</font>` : by}</a>` : ""} <span class="age" title="2026-01-01T00:00:00"><a href="item?id=${id}">${age}</a></span> <span id="unv_${id}">${voted ? ` | <a id='un_${id}' class='clicky' href='vote?id=${id}&amp;how=un'>unvote</a>` : ""}</span><span class="navs"> <a class="togg clicky" id="${id}" n="1" href="javascript:void(0)">[–]</a></span></span></div><br>
<div class="comment">${by ? `<div class="commtext ${shade}">${text}</div><div class="reply"><p><font size="1"><u><a href="reply?id=${id}&amp;goto=item%3Fid%3D100" rel="nofollow">reply</a></u></font></div>` : "[deleted]"}</div></td></tr></table></td></tr>`;

const filler = Array.from({ length: 30 }, (_, k) => ({ id: 300 + k, by: `reader${k}`, text: `Comment number ${k}. ${"Some words to fill the line. ".repeat(12)}` }));

const COMMENTS = [
  { id: 201, by: "marta", text: `First line.<p>&gt; a quoted line<p>See <a href="https:&#x2F;&#x2F;example.org&#x2F;?a=1&amp;b=2" rel="nofollow">https:&#x2F;&#x2F;example.org&#x2F;?a=1&amp;b=2</a> and <i>this</i>.` },
  { id: 202, by: "oskar", depth: 1, shade: "c5A", text: "Not a popular view.", voted: true },
  { id: 203, by: "ines", depth: 2, text: "<p><pre><code>  let x = 1 &lt; 2\n  let y = 2\n</code></pre>\nDone." },
  { id: 204, depth: 2 },
  { id: 205, by: "tomas", depth: 1, fresh: true, text: "Hello, I am new." },
  { id: 206, by: "vera", text: `<img src="x" onerror="window.stolen = 1"><a href="javascript:window.stolen = 1">click me</a><script>window.stolen = 1</script>Careful.` },
  ...filler,
];

const page = (inside, { title = "Thread", account = "" } = {}) => `<html lang="en" op="item"><head><meta name="viewport" content="width=device-width, initial-scale=1.0"><title>${title} | Hacker News</title></head><body><center><table id="hnmain" border="0"><tr><td><span class="pagetop"><b class="hnname"><a href="news">Hacker News</a></b></span></td><td><span class="pagetop">${account ? `<a id="me" href="user?id=${account}">${account}</a> (12) | <a id="logout" href="logout">logout</a>` : `<a href="login?goto=news">login</a>`}</span></td></tr><tr id="bigbox"><td>${inside}</td></tr></table></center>
<script>
  window.votes = [];
  document.addEventListener("click", (e) => { const a = e.target.closest(".clicky"); if (a) { e.preventDefault(); votes.push(a.id); } });
</script></body></html>`;


const form = (parent) =>
  `<form action="comment" method="post"><input type="hidden" name="parent" value="${parent}"><input type="hidden" name="hmac" value="abc123"><textarea name="text" rows="8" cols="80"></textarea><br><input type="submit" value="add comment"></form>`;

const row = ({ id, title, link = `item?id=${id}`, site, points, by, age = "5 hours ago", replies, voted, rank = 1 }) => `<tr class="athing submission" id="${id}"><td class="title"><span class="rank">${rank}.</span></td>${by ? vote(id, voted) : '<td><img src="s.gif"></td>'}<td class="title"><span class="titleline"><a href="${link}">${title}</a>${site ? `<span class="sitebit comhead"> (<a href="from?site=${site}"><span class="sitestr">${site}</span></a>)</span>` : ""}</span></td></tr><tr><td colspan="2"></td><td class="subtext">${by ? `<span class="subline"><span class="score" id="score_${id}">${points} points</span> by <a href="user?id=${by}">${by}</a> <span class="age"><a href="item?id=${id}">${age}</a></span> <span id="unv_${id}">${voted ? ` | <a id='un_${id}' class='clicky' href='vote?id=${id}&amp;how=un'>unvote</a>` : ""}</span> | <a href="item?id=${id}">${replies === 0 ? "discuss" : `${replies}&nbsp;comment${replies === 1 ? "" : "s"}`}</a></span>` : `<span class="age"><a href="item?id=${id}">${age}</a></span>`}</td></tr>`;

/** A page that lists stories. `intro` is the line above them. */
export const list = (rows, { intro = "", more = "?p=2", ...about } = {}) =>
  page(`${intro}<table border="0">${rows.map((it, k) => `${row({ rank: k + 1, ...it })}<tr class="spacer"></tr>`).join("")}<tr class="morespace"></tr><tr><td colspan="2"></td><td class='title'><a href='${more}' class='morelink' rel='next'>More</a></td></tr></table>`, { title: "Top", ...about });

/** A story and its comments. */
export const thread = (story, comments, { text = "", ...about } = {}) =>
  page(`<table class="fatitem" border="0">${row(story)}<tr><td colspan="2"></td><td><div class="toptext">${text}</div></td></tr><tr><td colspan="2"></td><td>${form(story.id)}</td></tr></table><br><table border="0" class="comment-tree">${comments.map(comment).join("")}</table>`, about);

export const LIST = list([
  { id: 100, title: "A story &amp; more", link: "https://example.org/post", site: "example.org", points: 42, by: "marta", replies: 36 },
  { id: 101, title: "Ask HN: Is this on?", points: 7, by: "oskar", replies: 1, voted: true },
  { id: 102, title: "A quiet one", link: "https://example.net/", site: "example.net", points: 1, by: "ines", replies: 0 },
  { id: 103, title: "Somebody is hiring", link: "https://example.com/jobs", site: "example.com" },
], { account: "vera" });

export const PAST = list([{ id: 100, title: "Yesterday", points: 42, by: "marta", replies: 3 }], {
  intro: `<div style="margin-left:36px">Stories from January 1, 2026 (UTC)<div style="margin-top:9px">Go back a <span class="hnmore"><a href="front?day=2025-12-31">day</a></span>.</div></div>`,
});

export const THREAD = thread({ id: 100, title: "A story &amp; more", link: "https://example.org/post", site: "example.org", points: 42, by: "marta", replies: 36 }, COMMENTS);

export const ONE_COMMENT = page(`<table class="fatitem" border="0"><tr class="athing" id="202"><td class="ind"></td>${vote(202)}<td class="default"><div><span class="comhead"><a href="user?id=oskar">oskar</a> <span class="age"><a href="item?id=202">3 hours ago</a></span> <span id="unv_202"></span><span class="navs"> | <a href="item?id=201">parent</a> | <a href="item?id=100#202" rel="nofollow">context</a><span class="onstory"> |  on: <a href="item?id=100" title="A story &amp; more">A story...</a></span></span></span></div><br><div class="comment"><div class="commtext c00">Not a popular view.</div></div></td></tr><tr><td colspan="2"></td><td>${form(202)}</td></tr></table><br><table border="0" class="comment-tree">${comment({ id: 203, by: "ines", text: "Done." })}</table>`);

export const POLL = page(`<table class="fatitem" border="0"><tr class="athing submission" id="100"><td></td><td class="title"><span class="titleline"><a href="item?id=100">Poll: tea or coffee?</a></span></td></tr><tr><td><table><tr class="athing" id="110"><td class="comment">Tea</td></tr><tr class="athing" id="111"><td class="comment">Coffee</td></tr></table></td></tr></table>`);

export const MISSING = "No such item.";
