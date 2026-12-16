# Dena managed video infrastructure

The application uses LiveKit as an open-source media server hosted and operated
by Dena. It does not require LiveKit Cloud or a third-party call API. This
repository contains the integration; the media server belongs on a dedicated
Dena-managed VM/network, separate from the Next.js app.

## Provisioning

### Pilot server profile

For the first low-volume pilot of two-person calls, with no recording,
transcoding, or AI media processing, provision a **dedicated VM with 4 vCPU,
8 GB RAM, public IPv4, and a 1 Gbps network interface** as an initial sizing
estimate. This is not a capacity guarantee: the actual limit depends on video
quality, participant network paths, and simultaneous rooms. Measure the target
load with LiveKit's load tester before inviting real users. Keep at least 20 GB
free disk for the OS, container images, and logs; call media is forwarded, not
stored by this configuration.

Use a provider/network that permits the required public UDP ports. Render web
services forward public traffic to one HTTP port, while LiveKit media requires
public WebRTC UDP ports, so the Dena app may remain on Render but the
self-hosted LiveKit node should run on a VM that supports this network model.

### Qualify in isolated Stage (not user-facing)

Keep both `DENA_LIVEKIT_ENABLED` and `DENA_LIVEKIT_ROOM_CONTROL_ENABLED` off wherever real users can reach Dena. The steps below are only for an isolated environment with synthetic accounts. The [admission contract](../../docs/implementation/dena-livekit-admission-contract.md) must pass on the pinned server before any user-facing enablement is reviewed.

1. Allocate a public VM for Stage and a separate one for Production. Give each
   environment its own API key, API secret, and DNS names. Do not reuse keys.
2. Create DNS A/AAAA records for the primary call hostname and TURN hostname,
   both pointing to that VM. Keep the app's `LIVEKIT_URL` set to the secure
   primary hostname, for example `wss://calls.stage.example.org`.
3. On a secured operator workstation, use LiveKit's official VM config
   generator. It produces Docker Compose, LiveKit, Caddy/TLS, and Redis
   configuration tailored to the DNS names:

   ```sh
   mkdir -p livekit-stage && cd livekit-stage
   docker pull livekit/generate
   docker run --rm -it -v "$PWD:/output" livekit/generate
   ```

   Review the generated files, restrict their permissions, and transfer them
   to the Dena VM. Keep the generated API secret out of git and CI logs.
4. Open only the LiveKit VM firewall ports required by the deployment:
   TCP 80/443 for certificate issuance and HTTPS/TURN-TLS, TCP 7881 for
   WebRTC-over-TCP, UDP 3478 for TURN, and UDP 50000-60000 for WebRTC media.
   Redis must remain private to the LiveKit deployment. Do not expose port 7880
   directly to the public internet; put signaling behind the generated TLS
   proxy.
5. Start the generated Compose stack and verify its health and TLS certificate.
   Set the matching `LIVEKIT_API_KEY` and `LIVEKIT_API_SECRET` in the Dena app's
   secret store and set `LIVEKIT_URL` in the isolated test app only. The app
   process must be able to reach the server's HTTPS API as well as browsers
   reaching the public WSS/media endpoints.
6. Configure the LiveKit webhook destination as
   `https://<dena-app-host>/api/webhooks/livekit` with the same environment's
   API key. Subscribe to `participant_joined`, `participant_left`,
   `participant_connection_aborted`, and `room_finished`. LiveKit signs the raw
   JSON body; Dena verifies the signature and persists provider event IDs to
   make retries idempotent. Keep the webhook endpoint on TLS and do not put
   webhook credentials in client code.
7. Run the separate Dena app worker with
   `DENA_LIVEKIT_QUOTA_SWEEP_URL=https://<internal-app-host>/api/internal/livekit-quota/sweep`
   and a unique random `DENA_LIVEKIT_QUOTA_WORKER_TOKEN` (at least 32
   characters). Start it with `npm run worker:livekit-quota`. It checks active
   overlap every second and closes the room automatically when its remaining
   paid seconds are used. Keep the worker URL on the private app network.
8. Before enabling Stage for users, test two authorized accounts from separate
   networks: camera/microphone permission, both-way audio/video, reconnect,
   end-call disconnection, denied role/quota/consent, TLS, UDP and TURN/TLS
   fallback. These checks do not qualify admission. Also prove denial before media, active-media cutoff, denial of prior and refreshed tokens on initial connections and reconnects, and fail-closed behavior on revocation-store loss. Use the complete acceptance matrix; reactive webhook removal is not a substitute. Keep user-facing access off unless qualification and separate release approval are complete.

LiveKit's official VM deployment guide and generator are the source of truth
for the generated version-specific configuration. Record the chosen server
image version and config checksum in the deployment change. Upgrade Stage
first and repeat both the network and admission matrices. A passing run does not authorize promotion.

For higher production traffic, size through repeatable tests rather than
extrapolating from the pilot VM. LiveKit's deployment guidance says CPU and
bandwidth bound capacity and recommends 10 Gbps or faster for production
setups. Its benchmarks also caution that capacity depends on tracks,
subscribers, and the amount of media delivered; each room must fit on one SFU
node. See the official [deployment](https://docs.livekit.io/transport/self-hosting/deployment/),
[ports and firewall](https://docs.livekit.io/transport/self-hosting/ports-firewall/),
and [benchmarking](https://docs.livekit.io/transport/self-hosting/benchmark)
guides.

## Application behavior

- A join token is room-scoped, issued only after Dena's server rechecks access,
  and expires after one hour. Expiry is an authentication lifetime; it is not
  a meeting duration or an automatic five-minute disconnect. New participant
  tokens restrict published track sources to camera and microphone and deny
  room data publishing; application messages use the authorized Dena APIs.
  This is a declared track-source restriction, not proof of the physical
  origin of a track. The currently unqualified self-hosted deployment must not be assumed to
  revoke issued tokens on removal. Upstream v1.14.0 has an opt-in revocation
  mechanism; see the [admission contract](../../docs/implementation/dena-livekit-admission-contract.md). A late-join webhook
  closing a room is reactive, not pre-admission rejection. Verify token replay
  on the pinned real server; release acceptance remains open. See
  [LiveKit token lifecycle](https://docs.livekit.io/frontends/reference/tokens-grants/).
- Ending a started call records the Dena lifecycle state and asks the
  self-hosted Room Service to delete its room, which disconnects connected
  participants. If the media API is temporarily unavailable, the app returns
  an error and retrying the end action retries media shutdown.
- Quota grants are stored in seconds (purchased whole minutes convert to
  seconds exactly). LiveKit presence webhooks add usage only for intervals when
  the student and at least one active institute member overlap. Usage is stored
  without minute rounding and finalized when the LiveKit room finishes. The
  quota worker ends the room when paid time is depleted; the measured usage
  remains the actual whole seconds reported by LiveKit.
- No recording, egress, screen sharing, or third-party call provider is enabled
  by this setup.

This is deployment preparation, not a claim that a Dena VM, DNS, TLS, firewall,
or Stage network test has already been provisioned.


### Reactive denied-join handling

A verified join in a known ineligible call (wrong lifecycle, unpaid or missing required consent, or expired started-call service validity) requests room shutdown. A join with missing current scoped membership in a still-valid started call requests removal of the exact participant instead of deleting the entire room. Neither branch books the rejected presence event; a replay rechecks current authority. Room Service failure propagates to the webhook retry boundary. This does not revoke a self-hosted JWT, prevent pre-webhook access, guarantee delivery or settle prior unrecorded presence. Real server tests remain required. See [Room Service SDK](https://docs.livekit.io/reference/server-sdk-js/classes/RoomServiceClient.html) and [token limitations](https://docs.livekit.io/frontends/reference/tokens-grants/).


### Finalized usage and delayed evidence

A recorded room_finished, including zero overlap, or an existing consume marks the settlement boundary. Eligible authenticated late presence can still be retained, but does not silently recalculate the finalized call projection or debit. The alternate verified usage writer cannot settle a call already finalized by presence. A discrepancy between historical evidence and final usage requires explicit reconciliation; no automatic correction or completeness guarantee is made. Late events without sufficient identity evidence remain rejected by existing checks.


### Quota sweep failure isolation

The existing authenticated worker now traverses bounded UUID cursor pages of started calls. It reports scanned, successfully closed and failed room counts; a partial page returns HTTP 503 with validated continuation, and a whole-page failure is retried without advancing. Failed rooms are revisited on subsequent traversals; cursor resets on restart/end. Each decision uses a consistent database snapshot, not an atomic remote operation. No synthetic room_finished or usage is generated. This prevents a single room error from aborting the rest of the page, not a guarantee of deadline coverage under overload or durable recovery. Measure real sweep duration and failure behavior before release.
