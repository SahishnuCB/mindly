# Mindly frontend

Preserve the approved visual identity in all future development. Obtain explicit approval from the project owner before redesigning the interface.

The approved landing page **after the introductory animation** and the authentication screens are the definitive visual references. Preserve them. When styles conflict, adapt the rest of the application to these references. Obtain explicit owner approval before any major visual change.

Apply this rule to every current and future screen, including dashboards, workspace cards, document management, uploads, dialogs, knowledge graphs, evidence and source viewers, exports and study tools.

- Use the shared tokens and controls in `client/src/theme.css` and `client/src/components/Theme.jsx`. Reuse SiteHeader, Panel and PrimaryButton where appropriate. Extend shared styles for repeated patterns. Avoid parallel palettes or screen-specific copies of shared styles.
- Match the charcoal canvas, subtle lavender glow, text hierarchy, DM Sans body, Manrope headings, solid lavender actions, control borders, rounded corners, glass surfaces, shadows, spacing, hover states and transitions. Use the landing example for graph and study styling and the authentication panel for forms and dialogs.
- Reuse Network and its original constellation animation and masking. Preserve the introductory animation, original assets and AuthCompanion robot with its attention and privacy behaviors. Never replace them with lookalikes.
- Retain responsive layouts, visible keyboard focus, accessible labels, dialog keyboard behavior and reduced motion. Check narrow phones and desktop layouts, hover and focus states and long content. Verify reference screens remain unchanged after shared theme edits. Run the client tests, lint, build and local browser workflows before handoff.
