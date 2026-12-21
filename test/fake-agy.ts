const args = process.argv.slice(2);
if (args[0] === "usage") {
	console.log("Gemini Models\tWeekly Limit Remaining\t5%\t");
	process.exit(0);
}
const prompt = args[args.indexOf("-p") + 1];
if (prompt === "quota") {
	console.error("error: Third-party quota reached. Resets in 68h19m54s.");
	process.exit(3);
}
if (prompt !== "empty") console.log(JSON.stringify(args));
