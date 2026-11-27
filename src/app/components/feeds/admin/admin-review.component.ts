import { Component, EventEmitter, Input, Output } from '@angular/core';

export interface ReviewRow { field: string; draft: string; saved: string; }
@Component({
  selector: 'app-admin-review',
  template: `<section class="review" aria-label="Review saved changes">
    <h3>Review before saving again</h3>
    <p>Your draft is retained. No changes will be resent automatically.</p>
    @if (!recovered) { <p>The saved state could not be checked.</p> }
    @else if (editing && !found) { <p>This item is no longer in the current list. It may have been removed.</p> }
    @else if (!editing) { <p>Check the list for an item created by your previous attempt before creating another.</p> }
    @else {
      <p>Current saved version: {{ version }}</p>
      <div class="scroll"><table><thead><tr><th>Field</th><th>Your draft</th><th>Saved value</th></tr></thead><tbody>
        @for (row of rows; track row.field) { <tr [class.changed]="row.draft !== row.saved"><th>{{ row.field }}</th><td>{{ row.draft }}</td><td>{{ row.saved }}</td></tr> }
      </tbody></table></div>
    }
    <div class="actions">
      <button type="button" (click)="reload.emit()" [disabled]="busy">Reload saved state</button>
      <button type="button" (click)="keep.emit()" [disabled]="busy || !recovered || (editing && !found)">Keep draft after review</button>
      <button type="button" (click)="reset.emit()" [disabled]="busy || !recovered">{{ found ? 'Use saved values' : 'Discard draft' }}</button>
    </div>
  </section>`,
  styles: `.review{border:1px solid #c9aa67;padding:16px;margin:20px 0;line-height:1.5}.scroll{overflow:auto}table{border-collapse:collapse;width:100%;font-size:.875rem}th,td{text-align:left;vertical-align:top;padding:8px;border-bottom:1px solid #526078;overflow-wrap:anywhere;min-width:100px}.changed{background:#423820}.actions{display:flex;gap:8px;flex-wrap:wrap;margin-top:16px}`
})
export class AdminReviewComponent {
  @Input() rows: ReviewRow[] = [];
  @Input() version?: number;
  @Input() recovered = false;
  @Input() editing = false;
  @Input() found = false;
  @Input() busy = false;
  @Output() reload = new EventEmitter<void>();
  @Output() keep = new EventEmitter<void>();
  @Output() reset = new EventEmitter<void>();
}
