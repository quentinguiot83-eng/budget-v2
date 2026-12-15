import { ChevronLeft, ChevronRight, ChevronsLeft, ChevronsRight } from "lucide-react";
import { month, monthLabel } from "../engine";

type Props = {
  selectedMonth: string;
  setMonth: (m: string) => void;
  moveViewingMonth: (dir: -1 | 1) => void;
  previousRecordedMonth?: string;
  recordedMonths: string[];
};

/** Sélecteur du mois affiché (flèches, retour au mois actuel, choix direct). */
export function MonthPicker({ selectedMonth, setMonth, moveViewingMonth, previousRecordedMonth, recordedMonths }: Props) {
  return (
    <div className="month-picker month-picker-inline-arrows">
      <div className="month-picker-arrow-group month-picker-arrow-group-prev">
        {selectedMonth>month()&&<button className="month-reset icon" type="button" aria-label="Revenir au mois actuel" title="Mois actuel" onClick={()=>setMonth(month())}><ChevronsLeft size={19}/></button>}
        <button className="icon" type="button" aria-label="Mois précédent" disabled={selectedMonth<=month()&&!previousRecordedMonth} onClick={()=>moveViewingMonth(-1)}><ChevronLeft size={18}/></button>
      </div>
      <label className="month-picker-current"><span aria-hidden="true">{monthLabel(selectedMonth)}</span>
        <input type="month" aria-label="Choisir le mois affiché" min={recordedMonths[0]||month()} value={selectedMonth}
          onChange={e=>{const m=e.target.value;if(m&&(m>=month()||recordedMonths.includes(m)))setMonth(m);}}/>
      </label>
      <div className="month-picker-arrow-group month-picker-arrow-group-next">
        <button className="icon" type="button" aria-label="Mois suivant" onClick={()=>moveViewingMonth(1)}><ChevronRight size={18}/></button>
        {selectedMonth<month()&&<button className="month-reset icon" type="button" aria-label="Revenir au mois actuel" title="Mois actuel" onClick={()=>setMonth(month())}><ChevronsRight size={19}/></button>}
      </div>
    </div>
  );
}
