# walkstat benchmark (2026-12-31T16:25:08Z)

```
== walkstat (text) ==
root: /home/runner/work/_temp/tree
files: 5000
bytes: 48951583
largest: 19998 d9/s0/f259.bin
	User time (seconds): 0.00
	System time (seconds): 0.01
	Elapsed (wall clock) time (h:mm:ss or m:ss): 0:00.01
	Maximum resident set size (kbytes): 2140
== walkstat --json ==
{"root":"/home/runner/work/_temp/tree","files":5000,"bytes":48951583,"largest":{"path":"d9/s0/f259.bin","bytes":19998}}

== du -sb ==
48951583	/home/runner/work/_temp/tree
== node fs walk ==
{"files":5000,"bytes":48951583,"ms":43}
```
