// Original two-colour drawings for the menu cover.
export function Bowl() {
  return <svg aria-hidden="true" width="52" height="48" viewBox="0 0 64 56" fill="none" stroke="currentColor" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round">
    <path d="M20 16C12 10 26 10 20 4M32 15C24 8 38 8 32 2M44 16C36 10 50 10 44 4"/>
    <path d="M5 23Q32 19 59 23Q55 47 32 49Q10 47 5 23Z" fill="currentColor"/>
    <path d="M22 53H42M2 23H62"/>
    <path stroke="var(--turmeric)" d="M22 30V32M41 30V32M27 37Q32 42 37 37"/>
  </svg>;
}

export function Brush() {
  return <svg aria-hidden="true" viewBox="0 0 380 28" preserveAspectRatio="none" fill="currentColor">
    <path d="M2 22Q118 -4 284 4Q390 9 375 18Q177 5 10 27L23 22Z"/>
    <path d="M86 24Q195 6 350 18L330 21Q200 14 86 24Z"/>
  </svg>;
}

export function Leaves() {
  return <svg aria-hidden="true" className="curry-leaves" viewBox="0 0 180 164" fill="var(--leaf)" stroke="var(--ink)" strokeWidth="2.5" strokeLinejoin="round">
    <path d="M166 148Q95 95 34 34" fill="none" strokeWidth="4" />
    <path d="M48 47Q13 43 4 4Q41 8 48 47ZM68 65Q41 40 73 3Q86 32 68 65ZM91 87Q63 54 112 17Q115 64 91 87ZM120 111Q98 63 159 47Q145 97 120 111ZM63 61Q30 37 3 67Q32 88 63 61ZM88 83Q53 70 17 106Q60 118 88 83ZM116 107Q75 100 50 148Q97 142 116 107Z"/>
    <path d="M41 40L19 18M68 56L71 23M93 78L105 36M122 101L145 61M54 62L21 67M77 88L39 101M104 116L70 137" stroke="var(--turmeric)" fill="none" strokeLinecap="round"/>
  </svg>;
}

export function Chilli() {
  return <svg aria-hidden="true" className="chilli" viewBox="0 0 200 110" stroke="var(--ink)" strokeWidth="3" strokeLinejoin="round" strokeLinecap="round">
    <path d="M8 97Q65 99 103 48C137 -1 181 42 147 71Q96 117 8 97Z" fill="var(--chilli)" />
    <path d="M117 32Q130 16 150 27Q169 2 194 8L192 16Q168 13 157 34Q171 47 155 62Q157 43 137 47Q145 34 117 32Z" fill="var(--leaf)" />
    <path d="M132 59Q107 87 77 91M65 93L60 94" fill="none" stroke="var(--ground)" strokeWidth="4"/>
  </svg>;
}

export function Flourish() {
  return <svg className="flourish" aria-hidden="true" viewBox="0 0 94 84" fill="none" stroke="currentColor" strokeWidth="7" strokeLinecap="round">
    <path d="M10 37L35 57"/><path d="M52 7L59 42"/><path d="M88 38L81 54"/>
  </svg>;
}

export function DeliveryRoute() {
  return <svg className="delivery-route" aria-hidden="true" viewBox="0 0 480 124" fill="none" stroke="var(--ink)" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
    <path d="M8 100H72M410 100H472" />
    <path id="delivery-road" d="M72 100C188 100 132 64 242 64S300 100 410 100" stroke="var(--leaf)" strokeDasharray="6 8" />
    <rect className="route-cover" x="72" y="60" width="338" height="44" stroke="none" fill="var(--ground)" />
    <use href="#delivery-road" opacity=".36" />
    <g>
      <path d="M14 100V56H65V100M25 100V76H39V100M48 76H57V88H48Z"/>
      <path fill="var(--turmeric)" d="M8 57L16 40H63L71 57Q71 73 55 62Q48 71 39 62Q32 71 23 62Q8 72 8 57Z"/>
      <path d="M28 40L23 57M39 40V57M51 40L55 57M21 31H58" />
    </g>
    <g>
      <path d="M418 100V61L442 39L466 61V100M431 100V76H444V100M453 75V81"/>
      <path fill="var(--chilli)" d="M410 61L442 31L474 61L468 67L442 43L416 67Z"/>
    </g>
    <g className="delivery-rider">
      <path d="M-54 -22H-45M-48 -14H-41M-60 -30H-47" stroke="var(--leaf)" />
      <circle cx="-20" cy="-8" r="8" fill="var(--ground)"/><circle cx="24" cy="-8" r="8" fill="var(--ground)"/>
      <path d="M-33 -12Q-27 -30 -6 -24L1 -14H12L19 -34H13M19 -34L25 -10M18 -15Q30 -23 36 -12Z" fill="var(--turmeric)" />
      <path d="M-35 -24V-43H-17V-24ZM-35 -36H-17" fill="var(--chilli)" />
      <path d="M-12 -25Q-15 -44 -3 -44L6 -35H15M-12 -25H5V-14" fill="var(--leaf)" />
      <path d="M-10 -49Q-13 -64 1 -61Q8 -59 7 -49L2 -44H-7Z" fill="var(--ground)" />
      <path d="M-11 -47Q-17 -64 0 -64Q8 -63 10 -55H0V-47Z" fill="var(--turmeric)" />
    </g>
  </svg>;
}
