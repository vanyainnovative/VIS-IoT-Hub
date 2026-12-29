# VFD and MQTT Architecture

## Context

- **Vanya Innovative Solutions Private Limited** builds and operates the software.
- **Bhaskar** owns/builds the controller and Quicktel modem gateway.
- **KabeerTech Engineering**, managed by **Praveen Dihari**, owns the VFDs.
- One Bhaskar gateway is connected to one or more VFDs over Modbus.
- The gateway publishes VFD data over MQTT and must receive Vanya commands over MQTT.

## Current and target architecture

```mermaid
flowchart LR
  subgraph KT["KabeerTech Engineering — VFD owner"]
    VFD1["VFD 1<br/>Modbus unit ID"]
    VFD2["VFD 2<br/>Modbus unit ID"]
  end

  subgraph BH["Bhaskar — gateway/device owner"]
    GATEWAY["Controller + Quicktel modem<br/>Modbus master"]
    GATEWAY <-->|"Modbus RTU / RS-485"| VFD1
    GATEWAY <-->|"Modbus RTU / RS-485"| VFD2
  end

  BROKER["MQTT broker<br/>Current development broker: test.mosquitto.org"]

  subgraph VANYA["Vanya Innovative Solutions — software"]
    BACKEND["Backend<br/>MQTT client + authenticated REST API"]
    DB[("MySQL<br/>latest raw frame + message logs")]
    APP["React Native app<br/>Hub + Logs"]
    BACKEND --> DB
    BACKEND -->|"Socket.IO: telemetry and log events"| APP
    APP -->|"REST: connect, status, send payload"| BACKEND
  end

  GATEWAY -->|"Agreed telemetry: bhaskar/BBB001/vfd"| BROKER
  BROKER -->|"Backend subscribes to telemetry and ACK"| BACKEND
  BACKEND -->|"Agreed command: vis/BBB001/vfd/command"| BROKER
  BROKER -.->|"Gateway must subscribe to command"| GATEWAY
  GATEWAY -.->|"Agreed ACK: bhaskar/BBB001/vfd/ack"| BROKER
```

The three topic names are agreed. The dashed gateway flows still require Bhaskar's firmware to subscribe/publish accordingly. No separate gateway status topic is in scope.

## Agreed topic contract

MQTT does not prescribe one universal topic hierarchy. For the current single-VFD setup, the agreed topics are:

```text
Bhaskar -> Vanya telemetry: bhaskar/BBB001/vfd
Vanya -> Bhaskar command:   vis/BBB001/vfd/command
Bhaskar -> Vanya ACK:       bhaskar/BBB001/vfd/ack
```

The backend subscribes to the telemetry and ACK topics and publishes commands. The gateway subscribes to `vis/BBB001/vfd/command`, publishes telemetry on `bhaskar/BBB001/vfd`, and publishes command acknowledgements on `bhaskar/BBB001/vfd/ack`.

### Extension for multiple VFDs

The agreed topics do not currently identify an individual VFD. Before a second VFD is added, agree on a stable `vfdId` mapped to the gateway's Modbus unit/slave ID. A compatible per-VFD extension would be:

```text
Bhaskar -> Vanya telemetry: bhaskar/BBB001/vfd/{vfdId}/telemetry
Vanya -> Bhaskar command:   vis/BBB001/vfd/{vfdId}/command
Bhaskar -> Vanya ACK:       bhaskar/BBB001/vfd/{vfdId}/ack
```

The gateway can subscribe to `vis/BBB001/vfd/+/command`; the backend can subscribe to the per-VFD telemetry and ACK filters. Use a stable tenant segment consistently if gateway IDs are not globally unique. Agree on the extension with Bhaskar before changing topics; keep the current single-VFD topic working during migration.

All topic segments are case-sensitive.

### Command frame sent by Vanya

The Hub Send button serializes this configured frame and publishes it to `vis/BBB001/vfd/command`. It is independent of the latest telemetry frame:

```json
{
  "frame_info": {
    "header_size_bytes": 5,
    "register_count": 10,
    "register_width_bits": 16,
    "total_size_bytes": 25,
    "endianness": "big-endian"
  },
  "header": [
    { "byte_index": 0, "name": "ID_BYTE_0", "value": "0x00" },
    { "byte_index": 1, "name": "ID_BYTE_1", "value": "0x00" },
    { "byte_index": 2, "name": "ID_BYTE_2", "value": "0x00" },
    { "byte_index": 3, "name": "ID_BYTE_3", "value": "0x00" },
    { "byte_index": 4, "name": "ID_BYTE_4", "value": "0x00" }
  ],
  "registers": [
    { "index": 0, "name": "REG_0", "byte_offset": 5, "value": "0x0001" },
    { "index": 1, "name": "REG_1", "byte_offset": 7, "value": "0x0001" },
    { "index": 2, "name": "REG_2", "byte_offset": 9, "value": "0x0001" },
    { "index": 3, "name": "REG_3", "byte_offset": 11, "value": "0x0000" },
    { "index": 4, "name": "REG_4", "byte_offset": 13, "value": "0x0000" },
    { "index": 5, "name": "REG_5", "byte_offset": 15, "value": "0x0000" },
    { "index": 6, "name": "REG_6", "byte_offset": 17, "value": "0x0000" },
    { "index": 7, "name": "REG_7", "byte_offset": 19, "value": "0x0000" },
    { "index": 8, "name": "REG_8", "byte_offset": 21, "value": "0x0000" },
    { "index": 9, "name": "REG_9", "byte_offset": 23, "value": "0x0000" }
  ]
}
```

The agreed ACK topic does not yet have a defined payload. The current command frame has no `commandId`, so the app cannot correlate an ACK with a particular send. Agree with Bhaskar on an ACK containing a command identifier, target VFD/Modbus unit, result (`applied` or `rejected`), completion time, and error details if applicable. Any future envelope or per-VFD metadata must be agreed with the gateway firmware before changing the current frame.

Suggested implementation points for Bhaskar:

1. Map each stable `vfdId` to one configured Modbus unit/slave ID.
2. Subscribe to the agreed `vis/BBB001/vfd/command`; validate the command before any Modbus write.
3. Publish telemetry to `bhaskar/BBB001/vfd` and acknowledgements to `bhaskar/BBB001/vfd/ack`.
4. Echo a `commandId` in the ACK only after the Modbus operation has a known result; report Modbus exceptions and timeouts explicitly.
5. Define the register address base, byte offsets, endianness, scaling/units, writable ranges, and how the five header bytes map to a Modbus operation. Confirm that the configured command frame above is exactly what the gateway expects.

For command delivery, use QoS 1 with retained messages disabled, include an expiry, and make repeated `commandId`s safe to deduplicate. A broker PUBACK is not proof that the gateway executed the Modbus write; the application-level ACK is required.

## Gaps between the project and target design

### Needed to support the described deployment

1. **Single hard-coded VFD:** the Hub currently shows one fixed card. It needs per-VFD configuration/selection before multi-VFD operation.
2. **Older command path remains:** the older device-control route publishes to `bhaskar/{deviceId}/control`; it should be reconciled with the agreed `vis/BBB001/vfd/command` path.
3. **ACK is not correlated to a command:** the backend subscribes/logs the agreed ACK topic but does not parse an ACK, match a `commandId`, or show a result in the Hub.
4. **Command frame is fixed in the app:** the Hub now publishes the configured frame shown above. Register values are not editable yet, and the frame has no command ID for ACK correlation.
5. **Modbus mapping is undefined:** register indexes/byte offsets in the JSON are not yet tied to Modbus addresses, unit IDs, write functions, endianness, scaling, or permitted values.

### Production and scale considerations

6. **Single-frame storage:** `mqtt_payloads` stores one latest raw payload per topic. Add per-VFD keys and define history/retention as the VFD count grows.
7. **No ownership model:** the database does not model KabeerTech as tenant, Bhaskar gateways, or VFDs as gateway children.
8. **Broker security:** the development setup uses a public broker over MQTT TCP. Production commands need a private/managed broker, TLS, per-gateway credentials, and topic ACLs.
9. **Delivery behavior:** current publishes use MQTT defaults (QoS 0, non-retained). Adopt agreed QoS, expiry, retry, and deduplication semantics; commands should not be retained.
10. **Validation:** validate topic IDs, frame size, writable register ranges, and command type before publishing. Do not treat any arbitrary telemetry frame as a safe write command.

## Implementation snapshot

- Hub telemetry is currently hard-coded to `bhaskar/BBB001/vfd`.
- The backend subscribes to `bhaskar/BBB001/vfd`, `bhaskar/BBB001/vfd/ack`, and `iot/devices/+/+`.
- The Hub Send endpoint publishes the configured frame to `vis/BBB001/vfd/command`.
- The Hub shows one fixed device card; the current schema has no gateway-to-multiple-VFD relationship.
- The single-VFD topics are agreed; the multi-VFD topic extension and command/ACK payload schema still need to be agreed.
