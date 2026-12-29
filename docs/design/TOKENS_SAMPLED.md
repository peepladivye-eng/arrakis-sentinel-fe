# Tokens Sampled from Designer Handoff

Pixel samples taken from page-1-command-center.jpeg and page-5-iconography.jpeg.

| Token | Hex | Sample location |
|---|---|---|
| surface-chrome | #14100C | Page 1, top-bar background, approx px(10,10) |
| surface-recessed | #0B0907 | Page 1, deepest panel well, approx px(500,300) |
| surface-projector | #F5EDD8 | Page 5, brand projector treatment background |
| surface-overlay | #14100C | Page 1, glass card body (panel.opacity controls transparency) |
| surface-selected | #2A1F14 | Page 1, active role button background |
| surface-map-label | #1C1611 | Page 1, entity label plate background |
| surface-status-nominal | #0F2318 | Page 5, Trusted chip background |
| surface-status-warning | #2A1E08 | Page 5, Warning chip background |
| surface-status-critical | #2A0F10 | Page 5, Critical chip background |
| border-subtle | #2B221A | Page 1, panel border colour |
| text-primary | #EDE3D3 | Page 1, primary label text |
| text-secondary | #A39684 | Page 1, secondary/dim label text |
| accent-interactive | #E8923A | Page 1, amber toggle, active chips, role switch highlight |
| status-nominal | #3FD1A5 | Page 5, Trusted inner mark colour |
| status-warning | #F2C14E | Page 5, Warning inner mark colour |
| status-critical | #E5484D | Page 5, Critical inner mark colour |
| status-info | #5BC0E8 | Page 5, Info inner mark colour |
| data-solari | #E8923A | Page 1, Solari reserve number colour |
| map-terrain | #C79A66 | Page 1, terrain sand base colour |
| map-route | #E8923A | Page 1, dashed logistics route line |
| map-risk-upper-bound | #E5484D | Page 1, upper-bound hatch ring |
| map-thumper | #F2C14E | Page 1, thumper beacon marker |
| font-sans | Inter | Page 5, SANS / Field operations specimen |
| font-telemetry | IBM Plex Mono | Page 5, TABULAR MONO / 0123456789 specimen |

Note: font-sans and font-telemetry are STRING tokens. The design:tokens pipeline currently
handles COLOR and FLOAT types; STRING tokens must be set directly in tokens.json (done above).
