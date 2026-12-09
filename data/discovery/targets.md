# Discovery targets

Where the weekly task looks for new films, in order of priority. It works
down the list, skipping grades in `data/candidates/SEEN.md` and names already
in `materials.json`. Manufacturer names here are starting points: the task
must still find the manufacturer's OWN website and a datasheet on it that
prints barrier values (WVTR/MVTR and/or OTR) with unit, thickness and
test conditions.

1. **EVOH films and EVOH grades with WVTR** — the database has 35 EVOH
   entries but only 3 with WVTR. (Kuraray EVAL film, Mitsubishi Chemical
   Soarnol)
2. **Transparent barrier films, AlOx / SiOx coated** — PET, BOPP, BOPA.
   (TOPPAN GL film, Dai Nippon Printing IB-Film, Mitsubishi Chemical
   Techbarrier, Amcor Ceramis, Toray, Jindal, Cosmo Films, Polyplex, UFlex)
3. **PE and BOPE films**, sealant and mono-material — only 12 PE entries.
4. **Pharma blister films** — PCTFE (Honeywell Aclar), COC (TOPAS
   Advanced Polymers), PVDC-coated PVC, cold-form laminates.
5. **Compostable and bio-based films** — PLA, cellulose, PBS, PHA.
   (Taghleef NATIVIA, Futamura NatureFlex)
6. **Metallised films** — BOPP, CPP, PET, high-barrier metallised.
7. **BOPA / nylon films**, plain and coated.
8. **BOPET films**, plain and coated, from manufacturers not yet in the
   database.
