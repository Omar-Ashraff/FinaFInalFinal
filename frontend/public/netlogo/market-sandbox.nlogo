;; MARKESTATE market sandbox — illustrative agent-based model.
;; Buyer leads spawn per channel (proportional to channel budget / CPL),
;; carry a segment interest, and try to reserve units in their segment's zone.
;; Outcomes EMERGE from the matching mechanic — nothing is hardcoded.
;; Data (channels, budgets, CPLs, segments, units, weights, affinity) is
;; injected from the real pipeline run via the postMessage bridge.

globals [
  channel-names channel-budgets channel-cpls   ;; injected from sim_payload
  segment-names segment-units segment-weights  ;; injected from sim_payload
  affinity                                      ;; affinity [channel] [segment], from real budget mix
  total-leads spawn-per-tick                    ;; set from the React control panel
  spent reservations wasted spawned
  unit-scale
]

breed [ units unit ]
breed [ leads lead ]

units-own [ seg sold? ]
leads-own [ seg src-channel patience ]

to startup
  ;; sample data so the model runs standalone; the app overwrites via the bridge
  set channel-names    [ "Instagram" "Facebook" "WhatsApp" "LinkedIn" ]
  set channel-budgets  [ 80000 60000 30000 40000 ]
  set channel-cpls     [ 800 600 300 1500 ]
  set segment-names    [ "Luxury Buyers" "Growing Families" "Young Professionals" ]
  set segment-units    [ 18 42 30 ]
  set segment-weights  [ 0.45 0.35 0.20 ]
  set affinity [ [ 0.70 0.20 0.10 ] [ 0.20 0.50 0.30 ] [ 0.10 0.50 0.40 ] [ 0.80 0.10 0.10 ] ]
  set total-leads 400
  set spawn-per-tick 4
  setup
end

to setup
  clear-turtles
  clear-all-plots
  clear-ticks
  set spent 0
  set reservations 0
  set wasted 0
  set spawned 0
  let n length segment-names
  ask patches [
    let z floor ((pxcor - min-pxcor) / (world-width / n))
    set pcolor ifelse-value (z mod 2 = 0) [ 1 ] [ 1.5 ]
  ]
  let total-units sum segment-units
  set unit-scale max (list 1 (ceiling (total-units / 150)))
  let i 0
  repeat n [
    let zx zone-center i n
    create-units max (list 1 round ((item i segment-units) / unit-scale)) [
      set seg i
      set sold? false
      set shape "house"
      set color gray + 2
      set size 1.4
      setxy (zx + random-float 6 - 3) (min-pycor + 2 + random-float (world-height - 10))
    ]
    set i i + 1
  ]
  reset-ticks
end

to go
  if (spawned >= total-leads and not any? leads) or (not any? units with [ not sold? ]) [ stop ]
  let n-ch length channel-names
  let eff n-values n-ch [ ci -> effective-budget ci ]
  repeat spawn-per-tick [
    if spawned < total-leads [
      let c pick-weighted (map [ [ b cpl ] -> b / max (list cpl 1) ] eff channel-cpls)
      let s ifelse-value (targeting-mode = "AI-targeted")
        [ pick-weighted (boosted-affinity c) ]
        [ random (length segment-names) ]
      create-leads 1 [
        set seg s
        set src-channel c
        set patience lead-patience
        set shape "person"
        set size 1.1
        set color item (s mod 14) base-colors
        setxy random-xcor (max-pycor - 1)
      ]
      set spawned spawned + 1
      set spent spent + item c channel-cpls   ;; acquiring one lead costs ~ its channel CPL
    ]
  ]
  ask leads [
    let zx zone-center seg (length segment-names)
    facexy zx (ycor - 2)
    rt (random 41) - 20
    fd 0.6
    if ycor < min-pycor + 1 [ set ycor min-pycor + 1 ]
    let candidate one-of (units in-radius 1.6) with [ (not sold?) and seg = [ seg ] of myself ]
    if candidate != nobody [
      ;; conversion strength = base assumption x how well this lead's source
      ;; channel matches its segment in the REAL plan's budget mix
      let match item seg (item src-channel affinity)
      ifelse random-float 1 < ((base-conversion-rate / 100) * (0.15 + 1.7 * match)) [
        ask candidate [ set sold? true  set color lime  set size 1.8 ]
        set reservations reservations + 1
        die
      ] [
        ;; failed pitch: lead cools off and looks elsewhere — mismatched leads
        ;; burn patience fast, which is what makes blanket targeting wasteful
        set patience patience - 12
        rt 90 + random 180
        fd 2
      ]
    ]
    set patience patience - 1
    if patience <= 0 [
      set wasted wasted + 1
      die
    ]
  ]
  tick
end

to-report zone-center [ idx n ]
  report min-pxcor + (world-width / n) * (idx + 0.5)
end

to-report channel-labels
  report [ "C1" "C2" "C3" "C4" "C5" "C6" ]
end

to-report effective-budget [ ci ]
  let b item ci channel-budgets
  let labels channel-labels
  let from-idx position shift-from labels
  let to-idx position shift-to labels
  if (from-idx != false) and (to-idx != false) and (from-idx != to-idx) and (from-idx < length channel-budgets) and (to-idx < length channel-budgets) [
    let moved (item from-idx channel-budgets) * (shift-pct / 100)
    if ci = from-idx [ set b b - moved ]
    if ci = to-idx [ set b b + moved ]
  ]
  report max (list b 0)
end

to-report pick-weighted [ ws ]
  let total sum ws
  if total <= 0 [ report random length ws ]
  let r random-float total
  let acc 0
  let i 0
  while [ i < length ws ] [
    set acc acc + item i ws
    if r < acc [ report i ]
    set i i + 1
  ]
  report (length ws) - 1
end

to-report boosted-affinity [ ci ]
  let row item ci affinity
  let n length segment-names
  ;; AI targeting adapts toward REMAINING inventory (like an optimizing
  ;; campaign reallocating spend) — blanket mode stays static. This is what
  ;; makes AI targeting matter on portfolios with concentrated inventory.
  let avail n-values n [ i -> count units with [ (not sold?) and seg = i ] ]
  let total-avail max (list (sum avail) 1)
  let weighted (map [ [ a w v ] -> a * w * (0.2 + (v / total-avail)) ] row segment-weights avail)
  let p-idx position prioritized-segment [ "S1" "S2" "S3" "S4" "S5" "S6" ]
  if (p-idx != false) and (p-idx < n) [
    set weighted n-values n [ i -> ifelse-value (i = p-idx) [ 2 * item i weighted ] [ item i weighted ] ]
  ]
  report weighted
end

to-report absorbed-pct
  let t count units
  report ifelse-value (t = 0) [ 0 ] [ 100 * (count units with [ sold? ]) / t ]
end

to-report cost-per-reservation
  report ifelse-value (reservations = 0) [ 0 ] [ spent / reservations ]
end

to-report wasted-rate
  report ifelse-value (spawned = 0) [ 0 ] [ 100 * wasted / spawned ]
end
@#$#@#$#@
GRAPHICS-WINDOW
330
10
767
448
-1
-1
13.0
1
10
1
1
1
0
0
0
1
0
32
0
32
1
1
1
ticks
30.0

BUTTON
10
10
100
43
setup
setup
NIL
1
T
OBSERVER
NIL
NIL
NIL
NIL
1

BUTTON
105
10
195
43
go
go
T
1
T
OBSERVER
NIL
NIL
NIL
NIL
0

CHOOSER
10
50
195
95
targeting-mode
targeting-mode
"AI-targeted" "Blanket"
0

SLIDER
10
100
195
133
base-conversion-rate
base-conversion-rate
1
25
6.0
1
1
%
HORIZONTAL

SLIDER
10
138
195
171
lead-patience
lead-patience
20
200
80.0
5
1
NIL
HORIZONTAL

CHOOSER
10
176
195
221
prioritized-segment
prioritized-segment
"none" "S1" "S2" "S3" "S4" "S5" "S6"
0

SLIDER
10
226
195
259
shift-pct
shift-pct
0
100
0.0
5
1
%
HORIZONTAL

CHOOSER
10
264
100
309
shift-from
shift-from
"none" "C1" "C2" "C3" "C4" "C5" "C6"
0

CHOOSER
105
264
195
309
shift-to
shift-to
"none" "C1" "C2" "C3" "C4" "C5" "C6"
0

MONITOR
10
315
100
360
absorbed %
absorbed-pct
1
1
11

MONITOR
105
315
195
360
cost / reservation
cost-per-reservation
0
1
11

MONITOR
10
365
100
410
wasted %
wasted-rate
1
1
11

MONITOR
105
365
195
410
leads spawned
spawned
0
1
11

TEXTBOX
775
15
995
180
Zones = buyer segments (left to right). Houses = unsold units. People = buyer leads arriving via ad channels.\n\nShift budget between channels (C1, C2, ... in the order shown in the app legend), prioritize a segment, or switch to Blanket targeting and watch clearance, cost and waste respond.
11
0.0
1

PLOT
10
455
330
615
Inventory absorbed %
ticks
%
0.0
10.0
0.0
100.0
true
false
"" ""
PENS
"default" 1.0 0 -14439633 true "" "plot absorbed-pct"

PLOT
335
455
655
615
Cost per reservation (EGP)
ticks
EGP
0.0
10.0
0.0
10.0
true
false
"" ""
PENS
"default" 1.0 0 -5298144 true "" "plot cost-per-reservation"

PLOT
660
455
980
615
Wasted-lead rate %
ticks
%
0.0
10.0
0.0
100.0
true
false
"" ""
PENS
"default" 1.0 0 -955883 true "" "plot wasted-rate"
@#$#@#$#@
## MARKESTATE Market Sandbox

Illustrative agent-based model of inventory clearance. Buyer leads spawn per
marketing channel (count proportional to channel budget / CPL), carry a segment
interest, and try to reserve unsold units in their segment zone. Mismatched or
slow leads expire as wasted spend.

This model explores trade-offs. It is NOT a forecast. All data (channels,
budgets, segments, unit counts, priority weights) is injected from a real
MARKESTATE pipeline run; conversion assumptions are editable sliders.
@#$#@#$#@
default
true
0
Polygon -7500403 true true 150 5 40 250 150 205 260 250

airplane
true
0
Polygon -7500403 true true 150 0 135 15 120 60 120 105 15 165 15 195 120 180 135 240 105 270 120 285 150 270 180 285 210 270 165 240 180 180 285 195 285 165 180 105 180 60 165 15

arrow
true
0
Polygon -7500403 true true 150 0 0 150 105 150 105 293 195 293 195 150 300 150

box
false
0
Polygon -7500403 true true 150 285 285 225 285 75 150 135
Polygon -7500403 true true 150 135 15 75 150 15 285 75
Polygon -7500403 true true 15 75 15 225 150 285 150 135
Line -16777216 false 150 285 150 135
Line -16777216 false 150 135 15 75
Line -16777216 false 150 135 285 75

bug
true
0
Circle -7500403 true true 96 182 108
Circle -7500403 true true 110 127 80
Circle -7500403 true true 110 75 80
Line -7500403 true 150 100 80 30
Line -7500403 true 150 100 220 30

butterfly
true
0
Polygon -7500403 true true 150 165 209 199 225 225 225 255 195 270 165 255 150 240
Polygon -7500403 true true 150 165 89 198 75 225 75 255 105 270 135 255 150 240
Polygon -7500403 true true 139 148 100 105 55 90 25 90 10 105 10 135 25 180 40 195 85 194 139 163
Polygon -7500403 true true 162 150 200 105 245 90 275 90 290 105 290 135 275 180 260 195 215 195 162 165
Polygon -16777216 true false 150 255 135 225 120 150 135 120 150 105 165 120 180 150 165 225
Circle -16777216 true false 135 90 30
Line -16777216 false 150 105 195 60
Line -16777216 false 150 105 105 60

car
false
0
Polygon -7500403 true true 300 180 279 164 261 144 240 135 226 132 213 106 203 84 185 63 159 50 135 50 75 60 0 150 0 165 0 225 300 225 300 180
Circle -16777216 true false 180 180 90
Circle -16777216 true false 30 180 90
Polygon -16777216 true false 162 80 132 78 134 135 209 135 194 105 189 96 180 89
Circle -7500403 true true 47 195 58
Circle -7500403 true true 195 195 58

circle
false
0
Circle -7500403 true true 0 0 300

circle 2
false
0
Circle -7500403 true true 0 0 300
Circle -16777216 true false 30 30 240

cow
false
0
Polygon -7500403 true true 200 193 197 249 179 249 177 196 166 187 140 189 93 191 78 179 72 211 49 209 48 181 37 149 25 120 25 89 45 72 103 84 179 75 198 76 252 64 272 81 293 103 285 121 255 121 242 118 224 167
Polygon -7500403 true true 73 210 86 251 62 249 48 208
Polygon -7500403 true true 25 114 16 195 9 204 23 213 25 200 39 123

cylinder
false
0
Circle -7500403 true true 0 0 300

dot
false
0
Circle -7500403 true true 90 90 120

face happy
false
0
Circle -7500403 true true 8 8 285
Circle -16777216 true false 60 75 60
Circle -16777216 true false 180 75 60
Polygon -16777216 true false 150 255 90 239 62 213 47 191 67 179 90 203 109 218 150 225 192 218 210 203 227 181 251 194 236 217 212 240

face neutral
false
0
Circle -7500403 true true 8 7 285
Circle -16777216 true false 60 75 60
Circle -16777216 true false 180 75 60
Rectangle -16777216 true false 60 195 240 225

face sad
false
0
Circle -7500403 true true 8 8 285
Circle -16777216 true false 60 75 60
Circle -16777216 true false 180 75 60
Polygon -16777216 true false 150 168 90 184 62 210 47 232 67 244 90 220 109 205 150 198 192 205 210 220 227 242 251 229 236 206 212 183

fish
false
0
Polygon -1 true false 44 131 21 87 15 86 0 120 15 150 0 180 13 214 20 212 45 166
Polygon -1 true false 135 195 119 235 95 218 76 210 46 204 60 165
Polygon -1 true false 75 45 83 77 71 103 86 114 166 78 135 60
Polygon -7500403 true true 30 136 151 77 226 81 280 119 292 146 292 160 287 170 270 195 195 210 151 212 30 166
Circle -16777216 true false 215 106 30

flag
false
0
Rectangle -7500403 true true 60 15 75 300
Polygon -7500403 true true 90 150 270 90 90 30
Line -7500403 true 75 135 90 135
Line -7500403 true 75 45 90 45

flower
false
0
Polygon -10899396 true false 135 120 165 165 180 210 180 240 150 300 165 300 195 240 195 195 165 135
Circle -7500403 true true 85 132 38
Circle -7500403 true true 130 147 38
Circle -7500403 true true 192 85 38
Circle -7500403 true true 85 40 38
Circle -7500403 true true 177 40 38
Circle -7500403 true true 177 132 38
Circle -7500403 true true 70 85 38
Circle -7500403 true true 130 25 38
Circle -7500403 true true 96 51 108
Circle -16777216 true false 113 68 74
Polygon -10899396 true false 189 233 219 188 249 173 279 188 234 218
Polygon -10899396 true false 180 255 150 210 105 210 75 240 135 240

house
false
0
Rectangle -7500403 true true 45 120 255 285
Rectangle -16777216 true false 120 210 180 285
Polygon -7500403 true true 15 120 150 15 285 120
Line -16777216 false 30 120 270 120

leaf
false
0
Polygon -7500403 true true 150 210 135 195 120 210 60 210 30 195 60 180 60 165 15 135 30 120 15 105 40 104 45 90 60 90 90 105 105 120 120 120 105 60 120 60 135 30 150 15 165 30 180 60 195 60 180 120 195 120 210 105 240 90 255 90 263 104 285 105 270 120 285 135 240 165 240 180 270 195 240 210 180 210 165 195
Polygon -7500403 true true 135 195 135 240 120 255 105 255 105 285 135 285 165 240 165 195

line
true
0
Line -7500403 true 150 0 150 300

line half
true
0
Line -7500403 true 150 0 150 150

pentagon
false
0
Polygon -7500403 true true 150 15 15 120 60 285 240 285 285 120

person
false
0
Circle -7500403 true true 110 5 80
Polygon -7500403 true true 105 90 120 195 90 285 105 300 135 300 150 225 165 300 195 300 210 285 180 195 195 90
Rectangle -7500403 true true 127 79 172 94
Polygon -7500403 true true 195 90 240 150 225 180 165 105
Polygon -7500403 true true 105 90 60 150 75 180 135 105

plant
false
0
Rectangle -7500403 true true 135 90 165 300
Polygon -7500403 true true 135 255 90 210 45 195 75 255 135 285
Polygon -7500403 true true 165 255 210 210 255 195 225 255 165 285
Polygon -7500403 true true 135 180 90 135 45 120 75 180 135 210
Polygon -7500403 true true 165 180 165 210 225 180 255 120 210 135
Polygon -7500403 true true 135 105 90 60 45 45 75 105 135 135
Polygon -7500403 true true 165 105 165 135 225 105 255 45 210 60
Polygon -7500403 true true 135 90 120 45 150 15 180 45 165 90

square
false
0
Rectangle -7500403 true true 30 30 270 270

square 2
false
0
Rectangle -7500403 true true 30 30 270 270
Rectangle -16777216 true false 60 60 240 240

star
false
0
Polygon -7500403 true true 151 1 185 108 298 108 207 175 242 282 151 216 59 282 94 175 3 108 116 108

target
false
0
Circle -7500403 true true 0 0 300
Circle -16777216 true false 30 30 240
Circle -7500403 true true 60 60 180
Circle -16777216 true false 90 90 120
Circle -7500403 true true 120 120 60

tree
false
0
Circle -7500403 true true 118 3 94
Rectangle -6459832 true false 120 195 180 300
Circle -7500403 true true 65 21 108
Circle -7500403 true true 116 41 127
Circle -7500403 true true 45 90 120
Circle -7500403 true true 104 74 152

triangle
false
0
Polygon -7500403 true true 150 30 15 255 285 255

triangle 2
false
0
Polygon -7500403 true true 150 30 15 255 285 255
Polygon -16777216 true false 151 99 225 223 75 224

truck
false
0
Rectangle -7500403 true true 4 45 195 187
Polygon -7500403 true true 296 193 296 150 259 134 244 104 208 104 207 194
Rectangle -1 true false 195 60 195 105
Polygon -16777216 true false 238 112 252 141 219 141 218 112
Circle -16777216 true false 234 174 42
Rectangle -7500403 true true 181 185 214 194
Circle -16777216 true false 144 174 42
Circle -16777216 true false 24 174 42
Circle -7500403 false true 24 174 42
Circle -7500403 false true 144 174 42
Circle -7500403 false true 234 174 42

turtle
true
0
Polygon -10899396 true false 215 204 240 233 246 254 228 266 215 252 193 210
Polygon -10899396 true false 195 90 225 75 245 75 260 89 269 108 261 124 240 105 225 105 210 105
Polygon -10899396 true false 105 90 75 75 55 75 40 89 31 108 39 124 60 105 75 105 90 105
Polygon -10899396 true false 132 85 134 64 107 51 108 17 150 2 192 18 192 52 169 65 172 87
Polygon -10899396 true false 85 204 60 233 54 254 72 266 85 252 107 210
Polygon -7500403 true true 119 75 179 75 209 101 224 135 220 225 175 261 128 261 81 224 74 135 88 99

wheel
false
0
Circle -7500403 true true 3 3 294
Circle -16777216 true false 30 30 240
Line -7500403 true 150 285 150 15
Line -7500403 true 15 150 285 150
Circle -7500403 true true 120 120 60
Line -7500403 true 216 40 79 269
Line -7500403 true 40 84 269 221
Line -7500403 true 40 216 269 79
Line -7500403 true 84 40 221 269

x
false
0
Polygon -7500403 true true 270 75 225 30 30 225 75 270
Polygon -7500403 true true 30 75 75 30 270 225 225 270
@#$#@#$#@
NetLogo 6.0.4
@#$#@#$#@

@#$#@#$#@

@#$#@#$#@

@#$#@#$#@

@#$#@#$#@
default
0.0
-0.2 0 0.0 1.0
0.0 1 1.0 0.0
0.2 0 0.0 1.0
link direction
true
0
Line -7500403 true 150 150 30 225
Line -7500403 true 150 150 270 225
@#$#@#$#@
0
@#$#@#$#@
