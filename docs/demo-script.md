# Agent Fleet: buildathon walkthrough

> **Entry demo:** the submitted 59-second video is
> [`demo/Agent-Fleet-Check-Before-Shipping.mp4`](../demo/Agent-Fleet-Check-Before-Shipping.mp4),
> focused on **Check before shipping** and the two Monid captures. This page is
> the longer optional walkthrough of the rest of the workspace.

**Opening line:** “I left three coding agents working last night. What changed, and what needs me first?”

Use an isolated install with `FLEET_DEMO_MODE=1` and no live credentials. Open the sandbox at `/?demo=1` in a fresh browser profile. The walkthrough is fictional sample data, not a replay of a real coding run.

## 0:00–0:15 | Pick what needs review

Start at the Morning Brief. Point to the flagged dashboard-query session, the reason it was flagged, and **Review session**. Open the session and show the observed changes or usage. Don't infer a test result or revision the collector did not record.

## 0:15–0:40 | Make a decision

Review the token comparison, add a short note about the investigation, then open **Prepare handoff**. Choose Codex and show the preview. Copy the handoff. Say: “This copies a prompt for me to review and paste. Fleet hasn't started another agent.”

Return to the review and choose **Save and mark reviewed**. Review a second session too, then show that both are out of the inbox.

## 0:40–1:00 | Come back tomorrow

Click **Advance to tomorrow**. Only the session with new evidence should return; the other reviewed session stays out. Tap the returning session to compare the new activity and token counts with what you reviewed.

## 1:00–1:15 | Open the same view with new data

Open the sample board. Show the chart and session rows, then choose **Save sample board**. Return to the brief and choose **Open saved sample board**. Explain that the layout is rendered with OpenUI from sample data, and reopening it does not call a model.

If showing live generation in a separate recording, label it separately. Don't show or connect real fleet data in the public demo. Show the budget as an alert, not a hard spending limit.

The previously recorded video in `demo/` covers the earlier dashboard flow. These steps are the plan for a new recording.

## Optional second pass: Coordinate the work

1. In Day 1 of the replay, open **Collision Radar**. Check the sample sessions
   with a matching workspace path, choose two different responsibilities,
   and save the split. Open the copy preview. Copying does not send it.
2. Open **Decision Cards** and save the reason behind one choice for that
   workspace. Advance to tomorrow. From the returning session, open the
   workspace's decisions. The saved split is also available under earlier
   activity in Collision Radar.
3. In **Overnight Replay**, move the timeline, pin one observation to compare,
   and inspect its session. Points record starts or latest activity, not
   every operation the agent performed.
4. In **Budget Reserve**, adjust the reserve and show the updated headroom.
   Changing the plan does not change the active limit. To update the
   monitoring limit, review the change and confirm it separately.

Sample splits, decisions and plans stay in this browser. **Reset sandbox**
clears sample changes without removing private workspace state.
