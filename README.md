# BloodNews

Hacker News you can actually read. A Chrome extension written in [Blood](https://blood-lang.org).

| Stories | Comments |
|---|---|
| ![A list of stories with big titles, points and comments](app/store/1-stories.png) | ![A thread with lines that show who answers whom](app/store/2-comments.png) |

- A typeface made to be easy to read, in lines of a comfortable length
- Light, dark, or the same as your system
- Lines that show who is answering whom, and threads you can fold
- Jump to the next thread, and come back from a link to exactly where you were
- Click its button, or the Y in the corner, to go to the original page and back. Voting, commenting and your account go through that page

## Install it

One command, and you don't need Blood:

```sh
curl -fsSL https://raw.githubusercontent.com/ja-818/blood-extensions/main/install.sh | sh
```

It says what BloodNews can see and asks before installing. Run it again to update.

- **Linux,** with Google Chrome or Chromium: it does everything. It asks for your password, and then you restart the browser.
- **Mac, or another browser based on Chrome:** it downloads BloodNews to a folder and tells you what to click, because Chrome only lets its own store do that part.
- **Windows:** download the zip from the [latest release](../../releases/latest) and unzip it into a new folder. In `chrome://extensions`, turn on Developer mode, click Load unpacked and pick that folder.

To remove it:

```sh
curl -fsSL https://raw.githubusercontent.com/ja-818/blood-extensions/main/install.sh | sh -s -- remove bloodnews
```

It doesn't collect anything and it has no server.

## Not there yet

The pages with forms still look like the original: logging in, submitting a story, editing a comment and your settings.

## Change it

It's made with [blood-extensions](https://github.com/ja-818/blood-extensions), which says how to get the tools. Then:

```sh
blood-ext run                                       # see it, and see every change as you save
blood check && blood lint && blood test             # its logic
npm install && blood-ext build && npm test          # in a real Chrome
```

`app/` is the extension, and `ext/` is its copy of the library. [`AGENTS.md`](AGENTS.md) explains the rest. Test pages and screenshots only use made-up content.

## License

[MIT](LICENSE). The typeface is [Atkinson Hyperlegible Next](https://www.brailleinstitute.org/freefont/), from the Braille Institute, under the [SIL Open Font License](app/Atkinson-LICENSE.txt). It's an independent project, not affiliated with Y Combinator or Hacker News.
