// PeerJS (WebRTC) 기반 서버 없는 방 코드 P2P 멀티플레이 매니저
window.NetManager = {
  peer: null,
  role: null,        // 'host' | 'guest' | null
  roomCode: null,
  myId: 'local',
  mode: 'gem',
  conns: {},         // host only: peerId -> DataConnection
  hostConn: null,    // guest only: DataConnection
  players: [],       // [{ id, name, guardianId, golden, team, isHost }]
  remoteInputs: {},  // host only: peerId -> { mx, my, aim, fire, ult }
  onRoomUpdate: null,
  onStatus: null,
  onStartMatch: null,
  onSnapshot: null,
  onMatchEnd: null,

  makeCode() {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    let s = '';
    for (let i = 0; i < 4; i++) s += chars[Math.floor(Math.random() * chars.length)];
    return s;
  },

  setStatus(msg) {
    if (this.onStatus) this.onStatus(msg);
  },

  createRoom(profile) {
    this.leave();
    if (typeof Peer === 'undefined') {
      this.setStatus('PeerJS 로드 실패: 인터넷 연결을 확인하세요.');
      return;
    }
    this.role = 'host';
    this.roomCode = this.makeCode();
    this.mode = profile.mode || 'gem';
    this.setStatus('방 생성 중...');

    const peerId = 'ZODIACBRAWL-' + this.roomCode;
    this.peer = new Peer(peerId, { debug: 1 });

    this.peer.on('open', (id) => {
      this.myId = id;
      this.players = [{
        id,
        name: profile.name,
        guardianId: profile.guardianId,
        golden: profile.golden,
        team: 0,
        isHost: true
      }];
      this.setStatus('방 생성 완료! 친구에게 방 코드를 공유하세요.');
      if (this.onRoomUpdate) this.onRoomUpdate();
    });

    this.peer.on('connection', (conn) => {
      conn.on('data', (msg) => this.handleHostMessage(conn, msg));
      conn.on('close', () => {
        delete this.conns[conn.peer];
        delete this.remoteInputs[conn.peer];
        this.players = this.players.filter(p => p.id !== conn.peer);
        if (window.Game && window.Game.running && window.Game.isMultiHost) {
          window.Game.convertDisconnectedToAI(conn.peer);
        }
        this.broadcastRoom();
        if (this.onRoomUpdate) this.onRoomUpdate();
      });
    });

    this.peer.on('error', (err) => {
      this.setStatus('연결 오류: ' + err.type);
    });
  },

  joinRoom(code, profile) {
    this.leave();
    if (typeof Peer === 'undefined') {
      this.setStatus('PeerJS 로드 실패: 인터넷 연결을 확인하세요.');
      return;
    }
    const clean = (code || '').trim().toUpperCase();
    if (clean.length !== 4) {
      this.setStatus('4자리 방 코드를 입력하세요.');
      return;
    }
    this.role = 'guest';
    this.roomCode = clean;
    this.setStatus('방장에게 접속 중...');

    this.peer = new Peer({ debug: 1 });
    this.peer.on('open', (id) => {
      this.myId = id;
      const conn = this.peer.connect('ZODIACBRAWL-' + clean, { reliable: true });
      this.hostConn = conn;

      conn.on('open', () => {
        this.setStatus('방에 입장했습니다!');
        conn.send({
          type: 'join',
          id,
          name: profile.name,
          guardianId: profile.guardianId,
          golden: profile.golden
        });
      });

      conn.on('data', (msg) => this.handleGuestMessage(msg));
      conn.on('close', () => {
        this.setStatus('방장과의 연결이 종료되었습니다.');
        if (window.Game && window.Game.running) window.Game.exitToLobby();
        this.leave();
      });
    });

    this.peer.on('error', (err) => {
      this.setStatus('입장 실패: 방 코드를 다시 확인하세요. (' + err.type + ')');
    });
  },

  handleHostMessage(conn, msg) {
    if (!msg || !msg.type) return;
    if (msg.type === 'join') {
      const maxP = this.mode === 'gem' ? 6 : 8;
      if (this.players.length >= maxP) {
        conn.send({ type: 'full' });
        return;
      }
      this.conns[conn.peer] = conn;
      const blueCnt = this.players.filter(p => p.team === 0).length;
      const redCnt = this.players.filter(p => p.team === 1).length;
      this.players.push({
        id: conn.peer,
        name: msg.name || '친구',
        guardianId: msg.guardianId || 'tiger',
        golden: !!msg.golden,
        team: blueCnt <= redCnt ? 0 : 1,
        isHost: false
      });
      this.broadcastRoom();
      if (this.onRoomUpdate) this.onRoomUpdate();
    } else if (msg.type === 'switchTeam') {
      const p = this.players.find(x => x.id === conn.peer);
      if (p) {
        p.team = p.team === 0 ? 1 : 0;
        this.broadcastRoom();
        if (this.onRoomUpdate) this.onRoomUpdate();
      }
    } else if (msg.type === 'input') {
      this.remoteInputs[conn.peer] = msg.input;
    }
  },

  handleGuestMessage(msg) {
    if (!msg || !msg.type) return;
    if (msg.type === 'room') {
      this.mode = msg.mode;
      this.players = msg.players;
      if (this.onRoomUpdate) this.onRoomUpdate();
    } else if (msg.type === 'full') {
      this.setStatus('방 인원이 가득 찼습니다.');
      this.leave();
    } else if (msg.type === 'start') {
      if (this.onStartMatch) this.onStartMatch(msg);
    } else if (msg.type === 'state') {
      if (this.onSnapshot) this.onSnapshot(msg.state);
    } else if (msg.type === 'end') {
      if (this.onMatchEnd) this.onMatchEnd(msg.result);
    }
  },

  broadcast(obj) {
    if (this.role !== 'host') return;
    Object.values(this.conns).forEach(c => {
      if (c && c.open) c.send(obj);
    });
  },

  broadcastRoom() {
    this.broadcast({ type: 'room', mode: this.mode, players: this.players });
  },

  setMode(mode) {
    if (this.role !== 'host') return;
    this.mode = mode;
    this.broadcastRoom();
    if (this.onRoomUpdate) this.onRoomUpdate();
  },

  switchMyTeam() {
    if (this.role === 'host') {
      const me = this.players.find(p => p.id === this.myId);
      if (me) me.team = me.team === 0 ? 1 : 0;
      this.broadcastRoom();
      if (this.onRoomUpdate) this.onRoomUpdate();
    } else if (this.role === 'guest' && this.hostConn && this.hostConn.open) {
      this.hostConn.send({ type: 'switchTeam' });
    }
  },

  sendInput(input) {
    if (this.role === 'guest' && this.hostConn && this.hostConn.open) {
      this.hostConn.send({ type: 'input', input });
    }
  },

  leave() {
    if (this.hostConn) { try { this.hostConn.close(); } catch (e) {} }
    Object.values(this.conns).forEach(c => { try { c.close(); } catch (e) {} });
    if (this.peer) { try { this.peer.destroy(); } catch (e) {} }
    this.peer = null;
    this.role = null;
    this.roomCode = null;
    this.conns = {};
    this.hostConn = null;
    this.players = [];
    this.remoteInputs = {};
    if (this.onRoomUpdate) this.onRoomUpdate();
  }
};
