# Four-phase buck   0.8 V / 60 A: a design of Converter Studio, computed with the book's script
# ConverterStudio {"schema":1,"topology":"buck","dependency":"pcm_models.py","omitted":["bulk_ESL","ceramic_ESL"],"model":"companion","frequency_Hz":500000,"points_V_A":[[5.7,60],[5.7,6],[6.3,60],[6.3,6]],"phase_margin":"degrees","gain_margin":"sampled_dB"}
# The inductance in series with the capacitors (250 pH, 100 pH at the ceramic ones) is not
# in the book's script: these lines reckon without it, so their numbers differ a little
# from those of the app.
try:
    from pcm_models import Buck, Exact, Shunt, margins, parts2
except ImportError as why:
    raise SystemExit(f"Put the supplied pcm_models.py beside this script and install NumPy and SciPy. {why}")

values = dict(Vo=0.800801603, L=330e-9, C=[0.00272, 88e-6], Rc=[0.0015, 500e-6], Fs=500e3,
              Ri=0.016, Se=58.3650744e3, td=49e-9, tb=99e-9, RL=0.001, Rsense=0.002,
              phases=4, Dmax=0.94,
              shunt=Shunt(Rs=0.002, Ls=200e-12, RC=100e-9, fa=10e6, place="inductor"))
comp = parts2(R2=2320, C1=15e-9, C2=2.2e-9, gm=0.00357, beta=0.749249249)
for Vg, Io in [(5.7, 60), (5.7, 6), (6.3, 60), (6.3, 6)]:
    at = f"{Vg:g} V, {Io:g} A: "
    try:
        c = Buck(Vg=Vg, R=0.800801603/Io, **values)
        e = Exact(c, comp)
        fx, pm, gm = margins(e)
    except (ValueError, RuntimeError) as why:
        print(at + "no operating point: " + str(why))
        continue
    print(at + (f"crossover {fx/1e3:.2f} kHz, phase margin {pm:.1f} deg, "
                f"gain margin {gm:.2f} dB" if e.stable() else "unstable")
          + f", Vc {e.Vc:.3f} V")
