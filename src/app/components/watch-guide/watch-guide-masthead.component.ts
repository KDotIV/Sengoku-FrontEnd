import { Component } from '@angular/core';

@Component({
  selector: 'app-watch-guide-masthead',
  template: `<header class="masthead">
    <div class="title-lockup">
      <span class="brand-stamp" aria-hidden="true">TV<span>FGC</span></span>
      <div>
        <p>BATTLELEDGER PRESENTS</p>
        <h1 id="watch-title" aria-label="TV_FGC Channel Guide">CHANNEL <span>GUIDE</span></h1>
      </div>
    </div>
    <div class="edition"><span>THE FIGHTING GAME NETWORK</span><strong>YOUR GAME.<br>YOUR CHANNEL.</strong><span>VOL. 01 / THE ARCADE EDITION</span></div>
  </header>
  <div class="strap"><span>FIND YOUR GAME. STAY FOR THE SET.</span><span aria-hidden="true">↓ ↘ → + P <b>◆</b> SELECT YOUR CHANNEL</span></div>`,
  styleUrl: './watch-guide-masthead.component.css'
})
export class WatchGuideMastheadComponent {}
