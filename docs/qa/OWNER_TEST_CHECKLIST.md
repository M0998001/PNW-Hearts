# Owner test checklist (Round 2)

These checks need a real phone, the deployed HTTPS site, or a person playing. Claude couldn't do them from its workspace, so none of them has been run. Tick each one with the device, browser and date.

## A. Installed web app on a real iPhone (Safari)

1. **Install.** Open the deployed site in Safari, use Share › Add to Home Screen, then launch it from the icon. *Pass:* it opens full screen with the title art, and the safe areas (notch, home bar) don't cover any button.
2. **First run.** Start a new game. *Pass:* the content notes appear first, then name entry, the drive and the prologue. At Danny's text, choose **Not tonight**: you keep your place and time. The next evening Danny asks again, and Main Street shows "Golden-hour walk".
3. **Saves.** Play to day 3, save to Slot 1, play two more days, then go to the title screen and Load Slot 1. *Pass:* you're asked to keep your current game. Choose Keep a copy, and check that both saves exist.
4. **Backup round trip.** Phone › System › Export backup.
   - *Pass:* the file lands in Files.
   - Then Import it: the summary shows the save and the collection, and **Collection only** adds nothing twice.
5. **Offline art.** On Wi-Fi, go to Phone › System › Artwork for offline play › Download.
   - *Pass:* progress shows; Stop keeps what's done and Retry finishes; the status says all artwork is saved.
   - Then switch to airplane mode, force-quit and relaunch: the title, portraits and backgrounds all show.
   - Open a gallery CG: it shows. If you never downloaded, it says it isn't saved on this device yet.
5b. **Offline artwork management.** In airplane mode, open Phone › System › Artwork for offline play. *Pass:* it opens, shows the saved status from your last download, Download is disabled, and Remove saved artwork works. Afterwards your saves and the gallery/endings are still there.
6. **Reconnect.** In airplane mode without downloaded art, open a scene with a new character (a placeholder appears), then turn the network back on. *Pass:* the portrait appears without restarting.
6b. **Quit with storage blocked.** Optional: in a Private Browsing tab, play a little, then Phone › System › Quit to title. *Pass:* if Safari refuses to save, you see "Your progress wasn't saved" with Try saving again / Export / Cancel / Quit without saving, and it never says progress was saved. If Safari does allow saving there, the game just saves and quits.
7. **Update.** After a new deploy, relaunch the installed app twice. *Pass:* the new version loads, saves and the gallery are kept, and saved art isn't wiped.
8. **VoiceOver.** Turn on VoiceOver and play one dialogue scene and one choice. *Pass:* each line is read, the Next, Skip and Log buttons are named, choices can be selected, and focus stays inside the dialogue.
9. **Text size and motion.** Turn on Large text and Reduce motion in System. *Pass:* dialogue, the Journal planner and the Phone tabs stay readable, and no text is cut off.

## B. Android (Chrome)

Repeat A1–A6 with Chrome's Install app. *Pass:* the same results.

## C. Desktop browser

1. Play with the keyboard only: Space/Enter to advance, number keys for choices, S to skip, Escape to close sheets. *Pass:* everything can be reached.
2. Export a backup on desktop, then import it on the phone. *Pass:* endings and gallery carry over.

## D. Human play (pacing and balance)

Section 07 of the brief asks for human playtesting before any more tuning. Please play at least:

1. **One relaxed route** (for example Hannah or Wren), playing as you normally would. Note:
   - the day you started dating (the bot's median is about day 10–11)
   - whether rent ever felt tight (the bot never fell into debt, because it works whenever money runs low)
   - the day the route ended (bot median about day 32)
2. **Bree's route without trying to save the shack.** The bot ends in Riptide in about a third of Bree runs. Decide whether that feels fair given the Journal's warnings.
3. **One two-person route**, for example Bree with Jules. Note whether seeing two people felt possible without a spreadsheet. The bot gets both people dating in about 40% of its pair runs.
4. **A friend-only run with one character.** Note whether the story reaching no ending (the route stays open as free play) feels acceptable or needs a closing scene.

Record anything confusing, too slow, or too punishing. These are the inputs for any further tuning of `affection.gainScale`, `pacing.meterGainScale`, pay or rent.
