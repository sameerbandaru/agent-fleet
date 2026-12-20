# Screenshot evidence

These are the two matched 560 x 560 crops from the Dec 15 live Monid capture of the synthetic Cedar Bay checkout pages under demo/ship-check. The crop has the same x=680 and y=20 origin in each original 1920 x 1080 PNG. It keeps the checkout action and displayed policy in view. Both captures returned the same refund sentence; only its placement differed. The provider reported USD $0.002 for each capture.

The captured sentence is "Cancel by 6 PM on 18 December for a full refund."
It appears above Confirm booking in the approved capture and in the footer
below Confirm booking in the candidate capture. Both captures were made through
the Monid API from the synthetic pages in `demo/ship-check/`; raw provider
responses and run receipts are not published.

These images contain no real customer or Fleet information. They are bundled so the demo can run with no Monid key, no network capture, and no additional spend. The local replay route checks each image by SHA-256:

- approved-review.png: 55ef13b997dbdd302d5ea0da849efa1000e6166c5c588565aa0303252f9e8e29
- candidate-review.png: 3d2ed758911ba4dfce093616e5ce5106c258233b3914c8692b6ed87aa5c00f72

Do not bundle raw provider responses, run receipts, credentials, account links, or screenshots of real checkout pages.
