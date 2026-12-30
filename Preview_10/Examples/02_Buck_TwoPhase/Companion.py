# 5 V point-of-load: a design of Converter Studio, computed with the book's script
# ConverterStudio {"schema":1,"topology":"buck","dependency":"pcm_models.py","omitted":[],"model":"companion","frequency_Hz":495327.02086621075,"points_V_A":[[9,5],[9,0.5],[13,5],[13,0.5]],"phase_margin":"degrees","gain_margin":"sampled_dB"}
try:
    from pcm_models import Buck, Exact, Shunt, margins, parts2
except ImportError as why:
    raise SystemExit(f"Put the supplied pcm_models.py beside this script and install NumPy and SciPy. {why}")

values = dict(Vo=4.99857651, L=6.8e-6, C=220e-6, Rc=0.006, Fs=495.327021e3, Ri=0.16,
              Se=81.5077895e3, td=49e-9, tb=99e-9, RL=0.004, Rsense=0.02, phases=2,
              Dmax=0.94, shunt=Shunt(Rs=0.02, Ls=2e-9, RC=100e-9, fa=10e6, place="inductor"))
comp = parts2(R2=14e3, C1=12e-9, C2=100e-12, gm=0.00357, beta=0.120034173)
for Vg, Io in [(9, 5), (9, 0.5), (13, 5), (13, 0.5)]:
    at = f"{Vg:g} V, {Io:g} A: "
    try:
        c = Buck(Vg=Vg, R=4.99857651/Io, **values)
        e = Exact(c, comp)
        fx, pm, gm = margins(e)
    except (ValueError, RuntimeError) as why:
        print(at + "no operating point: " + str(why))
        continue
    print(at + (f"crossover {fx/1e3:.2f} kHz, phase margin {pm:.1f} deg, "
                f"gain margin {gm:.2f} dB" if e.stable() else "unstable")
          + f", Vc {e.Vc:.3f} V")
