## ANSWERS

**(a) Two spaces.** Use MiniLM for text and CLIP for image-to-text discovery, with separately calibrated scores and conservative fusion. CLIP alone makes text-only matching inherit its visual bias; blindly combining spaces is also wrong until validation establishes comparable scores. Start with text, add image matching as an opt-in, testable increment.

**(b) Harmonic mean.** It penalizes one-sided fit more than arithmetic mean while remaining less brittle than `min`. But use it only after both directions have meaningful evidence; otherwise a sparse profile can suppress everyone. Fall back to v18 with an uncertainty label when evidence is thin.

**(c) Thompson sampling: no, not at tiny scale.** The posterior will mostly reflect priors, while randomized exposure makes the noise look like learning. Keep fixed, interpretable weights and collect consented outcomes; introduce bandits only after enough independent, age-separated observations per feature.

**(d) Still secretly keywords: yes.** The proposal embeds strings, then clusters and compares them. It improves semantic matching, but “meaning” is still model similarity, not an understood relationship. Also, publishing text embeddings can encode sensitive traits even when the source text is public.

**(e) Evidence display is underspecified.** “Already visible” does not mean appropriate to resurface: an old public post may expose context the author did not expect in a matching explanation. Show only the viewer’s own item and a candidate’s currently public item, with a hide-from-recommendations control and no private-community evidence. Recheck visibility at render time.

## BIGGEST PROBLEM

This is a large model-and-data pipeline before demonstrating that it improves meetings. Worker threads, image embeddings, clustering, posterior updates, impression logs, and deletion lifecycle compound operational and privacy risk. The directive says implement an evaluable baseline first. Prove text semantic retrieval against v18 with a small offline benchmark, then add one modality at a time.

## MY IDEA

Make Explore a deliberate bridge: each post gets a real **“Find people into this”** action. It uses that post’s approved text/image representation to retrieve same-band people, shows the shared post and a short evidence path, then offers the existing follow/message/request actions. No synthetic users or content; this directly tests whether discovery leads to human discovery, using real clicks and opt-in feedback.
