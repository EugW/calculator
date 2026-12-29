import "../db.js";
import { createArtifactCandidateHandler } from '../classes/ArtifactActionPrep';



self.onmessage = createArtifactCandidateHandler((message, transfer = []) => self.postMessage(message, transfer));
