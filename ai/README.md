# Daily Numbers helper for Claude and ChatGPT

A free AI helper that walks you through setting up Daily Numbers, fixes errors, and explains your numbers in plain English. Use whichever AI you already have.

## Claude (claude.ai, any plan that has Skills)

1. Download **[daily-numbers-claude-skill.zip](../dist/daily-numbers-claude-skill.zip)** (click it, then the **Download raw file** button).
2. In Claude, open **Settings → Capabilities**, find **Skills**, click **Upload skill**, and pick the zip.
3. Start a chat and say: *"Help me set up Daily Numbers."*

Claude uses the skill on its own whenever you mention Daily Numbers, your daily sales sheet, or an error from it.

## ChatGPT (a free custom GPT you make in 2 minutes)

You need a ChatGPT plan that can create GPTs.

1. Go to **[chatgpt.com/gpts/editor](https://chatgpt.com/gpts/editor)** and click **Configure**.
2. Fill in:
   - **Name:** Daily Numbers helper
   - **Description:** Sets up and explains the free Daily Numbers Google Sheet for Square businesses.
   - **Instructions:** open **[instructions.md](chatgpt/instructions.md)**, click **Copy raw file**, and paste.
   - **Conversation starters:**
     - Help me set up Daily Numbers
     - I got an error in my Daily Numbers sheet
     - Here's this morning's email, what does it mean?
     - How do I add my second location?
   - **Knowledge:** upload this repo's [README.md](../README.md) (download it first).
   - **Capabilities:** tick **Code Interpreter & Data Analysis** (so it can read a CSV you upload). Web search is not needed.
3. Click **Create**. Choose **Only me** or **Anyone with the link**.

## What the helper will and won't do

- It walks you through each step and waits for you.
- It reads error messages and tells you the fix.
- It explains your numbers: what changed since last week and what to try.
- It never asks for your Square token. If you paste one, it tells you to replace it.
- It doesn't give tax or legal advice.
